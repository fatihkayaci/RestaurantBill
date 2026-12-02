using MediatR;
using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Common;
using RestaurantBill.Application.DTOs;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Application.Mappings;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Shared;

namespace RestaurantBill.Application.Features.Restaurants.Queries.GetBranchByUserId
{
    public class GetRestaurantByUserIdQueryHandler : IRequestHandler<GetBranchByUserIdQuery, Result<BranchDto>>
    {
        private readonly IAppDbContext _db;
        private readonly ICurrentUserService _currentUser;

        public GetRestaurantByUserIdQueryHandler(IAppDbContext db, ICurrentUserService currentUser)
        {
            _db = db;
            _currentUser = currentUser;
        }

        public async Task<Result<BranchDto>> Handle(GetBranchByUserIdQuery request, CancellationToken cancellationToken)
        {
            Guid branchId = _currentUser.BranchId;
            Branch? branch = await _db.Branches
                .AsNoTracking()
                .Include(b => b.Company)
                .FirstOrDefaultAsync(x => x.Id == branchId, cancellationToken);
            if (branch is null)
                return Result<BranchDto>.Failure("Restoran bulunamadı.");

            int tableCount = await _db.Tables
                .AsNoTracking()
                .CountAsync(t => t.Region.BranchId == branchId, cancellationToken);
            int staffCount = await _db.UserBranches
                .AsNoTracking()
                .CurrentStaff()
                .CountAsync(ub => ub.BranchId == branchId, cancellationToken);
            // Ödenen kalemler siparişten düştüğü için ciro ödeme kayıtlarından hesaplanır.
            decimal revenue = await _db.Payments
                .AsNoTracking()
                .Where(p => p.CashRegister.BranchId == branchId)
                .SumAsync(p => (decimal?)p.TotalAmount, cancellationToken) ?? 0;

            return Result<BranchDto>.Success(branch.ToBranchDto(tableCount, staffCount, revenue));
        }
    }
}
