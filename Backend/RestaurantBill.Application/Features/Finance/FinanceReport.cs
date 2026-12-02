using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.DTOs.Finance;
using RestaurantBill.Application.Features.Reports;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Features.Finance;

// Gelir & Gider raporu. Satış geliri elle girilmez: dönemdeki ödemelerin toplamı, Satış raporuyla aynı kaynaktan
// (ReportPayments.InBranchRange, şubenin iş günü aralığı). Diğer gelir ve giderler kayıtlardan (işlem tarihi dönemde).
// Ürün maliyeti (Product.Cost) şimdilik rapora katılmaz.
public class GetFinanceReportQuery : IRequest<Result<FinanceReportDto>>
{
    public DateOnly From { get; set; }
    public DateOnly To { get; set; }
    /// <summary>Sahibin "Tümü" modunda tek şubeye süzer; admin için yok sayılır.</summary>
    public Guid? BranchId { get; set; }
}

public class GetFinanceReportQueryHandler(IAppDbContext db, IReportScopeResolver scope, IBusinessDayResolver businessDay)
    : IRequestHandler<GetFinanceReportQuery, Result<FinanceReportDto>>
{
    private record EntryRow(FinanceEntryType Type, string CategoryName, FinancePaymentMethod Method, decimal Amount);

    public async Task<Result<FinanceReportDto>> Handle(GetFinanceReportQuery request, CancellationToken cancellationToken)
    {
        DateOnly from = request.From;
        DateOnly to = request.To < request.From ? request.From : request.To;

        List<Branch> branches = await scope.ResolveAsync(request.BranchId, cancellationToken);
        if (branches.Count == 0)
            return Result<FinanceReportDto>.Success(new FinanceReportDto { From = from, To = to });

        decimal salesRevenue = 0;
        foreach (Branch branch in branches)
        {
            (DateTime fromUtc, DateTime toUtc) = businessDay.ToUtcRange(branch, from, to);
            salesRevenue += await db.Payments.AsNoTracking()
                .InBranchRange(branch.Id, fromUtc, toUtc)
                .SumAsync(p => (decimal?)p.TotalAmount, cancellationToken) ?? 0;
        }

        List<Guid> branchIds = branches.Select(b => b.Id).ToList();
        List<EntryRow> rows = await db.FinanceEntries.AsNoTracking()
            .Where(e => branchIds.Contains(e.BranchId) && !e.IsDeleted && e.Date >= from && e.Date <= to)
            .Select(e => new EntryRow(e.Type, e.Category.Name, e.PaymentMethod, e.Amount))
            .ToListAsync(cancellationToken);

        List<EntryRow> expenses = rows.Where(r => r.Type == FinanceEntryType.Gider).ToList();
        List<EntryRow> incomes = rows.Where(r => r.Type == FinanceEntryType.Gelir).ToList();
        decimal totalExpense = expenses.Sum(r => r.Amount);
        decimal otherIncome = incomes.Sum(r => r.Amount);
        decimal totalIncome = salesRevenue + otherIncome;

        return Result<FinanceReportDto>.Success(new FinanceReportDto
        {
            From = from,
            To = to,
            SalesRevenue = salesRevenue,
            OtherIncome = otherIncome,
            TotalIncome = totalIncome,
            TotalExpense = totalExpense,
            Net = totalIncome - totalExpense,
            ExpenseCount = expenses.Count,
            IncomeCount = incomes.Count,
            ExpenseByCategory = ByCategory(expenses, totalExpense),
            IncomeByCategory = ByCategory(incomes, otherIncome),
            ExpenseByPaymentMethod = expenses
                .GroupBy(r => r.Method)
                .Select(g => new FinanceMethodTotalDto
                {
                    Method = g.Key,
                    Amount = g.Sum(r => r.Amount),
                    Count = g.Count(),
                    Percent = Percent(g.Sum(r => r.Amount), totalExpense),
                })
                .OrderByDescending(m => m.Amount)
                .ToList(),
        });
    }

    // "Tümü" modunda şubelerin aynı adlı kategorileri tek satırda toplanır.
    private static List<FinanceCategoryTotalDto> ByCategory(List<EntryRow> rows, decimal total) => rows
        .GroupBy(r => r.CategoryName, StringComparer.CurrentCultureIgnoreCase)
        .Select(g => new FinanceCategoryTotalDto
        {
            CategoryName = g.First().CategoryName,
            Amount = g.Sum(r => r.Amount),
            Count = g.Count(),
            Percent = Percent(g.Sum(r => r.Amount), total),
        })
        .OrderByDescending(c => c.Amount)
        .ThenBy(c => c.CategoryName, StringComparer.CurrentCulture)
        .ToList();

    private static decimal Percent(decimal part, decimal total) => total > 0 ? Math.Round(part / total * 100, 1) : 0;
}
