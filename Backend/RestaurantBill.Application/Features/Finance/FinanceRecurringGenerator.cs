using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Application.Features.Finance;

// Tekrarlayan kalemlerin vadelerini üreten tek yer (idempotent). Bugüne (şubenin iş günü: gün sonu saati + saat dilimi,
// raporlarla aynı IBusinessDayResolver) kadar vadesi gelmiş, henüz işlenmemiş vadeler için:
//   - sabit tutarlı tanım → FinanceEntry otomatik yazılır, vade "Yazıldı";
//   - değişken tutarlı tanım → vade "Bekliyor" (rapora girmez; yönetici onaylayınca kayda dönüşür).
// İki yerden çağrılır: günlük arka plan servisi (tüm şubeler) ve Gelir & Gider sayfası açılışı (o şube, catch-up).
// Aynı vade iki kez üretilmez: tanımın GeneratedThrough'u ilerler ve (RecurringId, DueDate) benzersiz indeksi eşzamanlı
// ikinci üretimi reddeder; o durumda bizim eklediklerimiz bırakılır (diğer çalışma zaten yazdı).
public sealed class FinanceRecurringGenerator(IAppDbContext db, IBusinessDayResolver businessDay, TimeProvider clock)
{
    public const string SystemActor = "Sistem";

    /// <summary>Şubenin bugünkü iş günü.</summary>
    public DateOnly Today(Branch branch) => businessDay.ResolveBusinessDay(branch, clock.GetUtcNow().UtcDateTime);

    /// <summary>Verilen şubelerin bütün tanımları için. Üretilen vade sayısını döner.</summary>
    public Task<int> GenerateForBranchesAsync(IEnumerable<Guid> branchIds, CancellationToken cancellationToken)
    {
        List<Guid> ids = branchIds.ToList();
        return GenerateAsync(r => ids.Contains(r.BranchId), cancellationToken);
    }

    /// <summary>Tek tanım için (oluşturma ve düzenleme öncesi).</summary>
    public Task<int> GenerateForRecurringAsync(Guid recurringId, CancellationToken cancellationToken)
        => GenerateAsync(r => r.Id == recurringId, cancellationToken);

    /// <summary>Bütün şubeler (arka plan servisi).</summary>
    public Task<int> GenerateAllAsync(CancellationToken cancellationToken)
        => GenerateAsync(_ => true, cancellationToken);

    private async Task<int> GenerateAsync(System.Linq.Expressions.Expression<Func<FinanceRecurring, bool>> filter, CancellationToken cancellationToken)
    {
        List<FinanceRecurring> recurrings = await db.FinanceRecurrings
            .Include(r => r.Category)
            .Where(r => r.IsActive && !r.IsDeleted)
            .Where(filter)
            .ToListAsync(cancellationToken);
        if (recurrings.Count == 0)
            return 0;

        List<Guid> branchIds = recurrings.Select(r => r.BranchId).Distinct().ToList();
        Dictionary<Guid, Branch> branches = await db.Branches.AsNoTracking()
            .Where(b => branchIds.Contains(b.Id))
            .ToDictionaryAsync(b => b.Id, cancellationToken);

        int total = 0;
        foreach (FinanceRecurring recurring in recurrings)
        {
            if (!branches.TryGetValue(recurring.BranchId, out Branch? branch))
                continue;
            total += await GenerateOneAsync(recurring, Today(branch), cancellationToken);
        }
        return total;
    }

    private async Task<int> GenerateOneAsync(FinanceRecurring recurring, DateOnly today, CancellationToken cancellationToken)
    {
        // Kategori sonradan silindiyse üretim bekler: tanım düzenlenip yeni kategori seçilince kaçan vadeler (12 ay
        // sınırı içinde) üretilir.
        if (recurring.Category.IsDeleted)
            return 0;

        IReadOnlyList<DateOnly> dueDates = recurring.DueDatesToGenerate(today);
        if (dueDates.Count == 0)
        {
            if (recurring.GeneratedThrough is null || recurring.GeneratedThrough < today)
            {
                recurring.MarkGeneratedThrough(today);
                await db.SaveChangesAsync(cancellationToken);
            }
            return 0;
        }

        // Savunma: GeneratedThrough ile tutarlı olmalı ama zaten üretilmiş bir vade varsa yeniden üretilmez.
        DateOnly first = dueDates[0], last = dueDates[^1];
        HashSet<DateOnly> existing = (await db.FinanceRecurringOccurrences.AsNoTracking()
                .Where(o => o.RecurringId == recurring.Id && o.DueDate >= first && o.DueDate <= last)
                .Select(o => o.DueDate)
                .ToListAsync(cancellationToken))
            .ToHashSet();

        List<object> added = [];
        List<DateOnly> written = [];
        List<DateOnly> pending = [];
        try
        {
            foreach (DateOnly dueDate in dueDates.Where(d => !existing.Contains(d)))
                AddOccurrence(recurring, dueDate, added, written, pending);
        }
        catch (DomainException)
        {
            // Tanım artık geçerli bir kayıt üretemiyor (ör. kategori uyumsuz): bu tanımı atla, diğerleri sürsün.
            Detach(added, null);
            return 0;
        }

        recurring.MarkGeneratedThrough(today);

        if (written.Count + pending.Count > 0)
        {
            string label = FinanceRecurringRules.Label(recurring);
            string type = FinanceEntryRules.TypeLabel(recurring.Type);
            string message = recurring.IsFixedAmount
                ? $"Tekrarlayan {type} \"{label}\" için {written.Count} kayıt otomatik yazıldı ({FinanceEntryRules.Money(recurring.Amount)}; {Dates(written)})."
                : $"Tekrarlayan {type} \"{label}\" için {pending.Count} vade onay bekliyor ({Dates(pending)}).";
            AuditLog log = AuditLog.Create(recurring.BranchId, SystemActor, AuditLogCategory.Payment, AuditLogSeverity.Info,
                "FinanceRecurringGenerated", message, nameof(FinanceRecurring), recurring.Id);
            db.AuditLogs.Add(log);
            added.Add(log);
        }

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Aynı vadeyi eşzamanlı başka bir çalışma (servis ya da başka bir sayfa) yazdı; benzersiz indeks bizimkini
            // reddetti. Eklediklerimizi bırakıp tanımı izlemeden çıkarırız; sonraki çalışma güncel durumdan devam eder.
            Detach(added, recurring);
            return 0;
        }

        return written.Count + pending.Count;
    }

    private void AddOccurrence(FinanceRecurring recurring, DateOnly dueDate, List<object> added, List<DateOnly> written, List<DateOnly> pending)
    {
        FinanceRecurringOccurrence occurrence;
        if (recurring.IsFixedAmount)
        {
            FinanceEntry entry = FinanceEntry.CreateFromRecurring(recurring, recurring.Category, recurring.Amount, dueDate,
                recurring.PaymentMethod, recurring.Description);
            db.FinanceEntries.Add(entry);
            added.Add(entry);
            occurrence = FinanceRecurringOccurrence.CreateWritten(recurring, dueDate, entry);
            written.Add(dueDate);
        }
        else
        {
            occurrence = FinanceRecurringOccurrence.CreatePending(recurring, dueDate);
            pending.Add(dueDate);
        }
        db.FinanceRecurringOccurrences.Add(occurrence);
        added.Add(occurrence);
    }

    private void Detach(List<object> added, FinanceRecurring? recurring)
    {
        foreach (var tracked in db.ChangeTracker.Entries().Where(e => added.Contains(e.Entity) || e.Entity == recurring).ToList())
            tracked.State = EntityState.Detached;
    }

    private static string Dates(List<DateOnly> dates) => dates.Count <= 3
        ? string.Join(", ", dates.Select(d => d.ToString("dd.MM.yyyy")))
        : $"{dates[0]:dd.MM.yyyy} – {dates[^1]:dd.MM.yyyy}";
}
