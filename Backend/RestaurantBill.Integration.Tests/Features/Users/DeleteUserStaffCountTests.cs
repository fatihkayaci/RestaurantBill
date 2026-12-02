using Microsoft.EntityFrameworkCore;
using RestaurantBill.Application.Features.Restaurants.Queries.GetBranchByUserId;
using RestaurantBill.Application.Features.Users.Commands.DeleteUser;
using RestaurantBill.Application.Features.Users.Queries.GetUserByRestaurantId;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Integration.Tests.Infrastructure;

namespace RestaurantBill.Integration.Tests.Features.Users;

// Admin bir çalışanı silince hem Çalışanlar listesi hem Ayarlar'daki şube çalışan sayısı düşer ve üyelik satırı açık kalmaz.
public class DeleteUserStaffCountTests : IntegrationTestBase
{
    private async Task<User> AddStaffAsync(Guid branchId, string name, UserRole role)
    {
        User user = User.Create(name, "", "");
        DbContext.Users.Add(user);
        Branch branch = await DbContext.Branches.SingleAsync(b => b.Id == branchId);
        DbContext.UserBranches.Add(UserBranch.Create(user, branch, name.ToLowerInvariant(), null, role));
        await DbContext.SaveChangesAsync();
        return user;
    }

    private async Task<(int List, int Settings)> CountsAsync()
    {
        var list = await new GetUserByRestaurantIdCommandHandler(AppDb, CurrentUser)
            .Handle(new GetUserByRestaurantIdCommand(), CancellationToken.None);
        var settings = await new GetRestaurantByUserIdQueryHandler(AppDb, CurrentUser)
            .Handle(new GetBranchByUserIdQuery(), CancellationToken.None);
        Assert.True(list.IsSuccess, list.Error);
        Assert.True(settings.IsSuccess, settings.Error);
        return (list.Value!.Count(), settings.Value!.StaffCount);
    }

    // Ayarlar sorgusu şubeyi şirketiyle birlikte yükler; temel kurulumdaki şubeye bir şirket bağlanır.
    private async Task AttachCompanyAsync()
    {
        User owner = User.Create("Sahip", "", "");
        DbContext.Users.Add(owner);
        Company company = Company.Create("Test Şirket", owner);
        DbContext.Companies.Add(company);
        Branch branch = await DbContext.Branches.SingleAsync(b => b.Id == RestaurantId);
        DbContext.Entry(branch).Property(b => b.CompanyId).CurrentValue = company.Id;

        // Silme işlemi denetim kaydına işlemi yapanın adını yazar.
        User actor = User.Create("Yönetici", "", "");
        DbContext.Users.Add(actor);
        DbContext.Entry(actor).Property(u => u.Id).CurrentValue = UserId;
        await DbContext.SaveChangesAsync();
    }

    [Fact]
    public async Task DeletingStaff_RemovesMembershipAndKeepsCountsInSync()
    {
        await AttachCompanyAsync();
        await AddStaffAsync(RestaurantId, "Garson", UserRole.Waiter);
        User cashier = await AddStaffAsync(RestaurantId, "Kasiyer", UserRole.Cashier);
        await AddStaffAsync(OtherRestaurantId, "Diger", UserRole.Waiter);

        Assert.Equal((2, 2), await CountsAsync());

        var result = await new DeleteUserCommandHandler(AppDb, CurrentUser)
            .Handle(new DeleteUserCommand { UserId = cashier.Id }, CancellationToken.None);

        Assert.True(result.IsSuccess, result.Error);
        Assert.Equal((1, 1), await CountsAsync());
        Assert.All(DbContext.UserBranches.Where(ub => ub.UserId == cashier.Id), ub => Assert.True(ub.IsDeleted));
    }
}
