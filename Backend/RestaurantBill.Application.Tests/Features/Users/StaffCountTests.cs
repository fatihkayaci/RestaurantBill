using RestaurantBill.Application.Features.Restaurants.Queries.GetBranchByUserId;
using RestaurantBill.Application.Features.Restaurants.Queries.GetMyBranches;
using RestaurantBill.Application.Features.Stats.Queries.GetOwnerDashboard;
using RestaurantBill.Application.Features.Users.Commands.DeleteUser;
using RestaurantBill.Application.Features.Users.Queries.GetUserByRestaurantId;
using RestaurantBill.Application.Tests.Fakes;
using RestaurantBill.Application.Tests.Infrastructure;
using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;

namespace RestaurantBill.Application.Tests.Features.Users;

// Çalışan sayısı üç ekranda (Çalışanlar, Şubeler/Ayarlar, Şirket Genel Bakış) aynı kuralla çıkmalı:
// silinmemiş üyelik + silinmemiş kullanıcı. Admin sayılır, Owner'ın üyeliği olmadığı için sayılmaz.
public class StaffCountTests : ApplicationTestBase
{
    private static void SetId(BaseEntity entity, Guid id)
        => typeof(BaseEntity).GetProperty(nameof(BaseEntity.Id))!.SetValue(entity, id);

    private User _owner = default!;
    private Company _company = default!;
    private Branch _branch = default!;

    private async Task SeedAsync()
    {
        _owner = User.Create("Sahip", "owner@mail.com", "05001234567");
        SetId(_owner, Guid.NewGuid());
        DbContext.Users.Add(_owner);
        _company = Company.Create("Test Restoran", _owner);
        DbContext.Companies.Add(_company);
        _branch = Branch.Create(_company.Id, "Merkez", "Y", "111", "a@mail.com", "İstanbul", "Kadıköy", "Adres", 0);
        SetId(_branch, Guid.NewGuid());
        DbContext.Branches.Add(_branch);
        await DbContext.SaveChangesAsync();
    }

    private async Task<User> AddStaffAsync(string name, UserRole role)
    {
        User user = User.Create(name, "", "");
        SetId(user, Guid.NewGuid());
        DbContext.Users.Add(user);
        DbContext.UserBranches.Add(UserBranch.Create(user, _branch, name.ToLowerInvariant().Replace(" ", ""), null, role));
        await DbContext.SaveChangesAsync();
        return user;
    }

    private FakeCurrentUserService Owner(bool branchMode = true)
        => new() { UserId = _owner.Id, Role = "Owner", CompanyId = _company.Id, BranchId = branchMode ? _branch.Id : _company.Id };

    private async Task<(int List, int MyBranches, int Settings, int Dashboard)> CountsAsync()
    {
        var list = await new GetUserByRestaurantIdCommandHandler(Db, Owner())
            .Handle(new GetUserByRestaurantIdCommand(), CancellationToken.None);
        var branches = await new GetMyBranchesQueryHandler(Db, Owner())
            .Handle(new GetMyBranchesQuery(), CancellationToken.None);
        var settings = await new GetRestaurantByUserIdQueryHandler(Db, Owner())
            .Handle(new GetBranchByUserIdQuery(), CancellationToken.None);
        var dashboard = await new GetOwnerDashboardQueryHandler(Db, Owner(branchMode: false))
            .Handle(new GetOwnerDashboardQuery(), CancellationToken.None);

        Assert.True(list.IsSuccess, list.Error);
        Assert.True(branches.IsSuccess, branches.Error);
        Assert.True(settings.IsSuccess, settings.Error);
        Assert.True(dashboard.IsSuccess, dashboard.Error);

        return (
            list.Value!.Count(),
            Assert.Single(branches.Value!).StaffCount,
            settings.Value!.StaffCount,
            Assert.Single(dashboard.Value!.BranchPerformance).StaffCount);
    }

    [Fact]
    public async Task AllScreens_IgnoreLegacyOrphanMembershipOfDeletedUser()
    {
        await SeedAsync();
        await AddStaffAsync("Yönetici", UserRole.Admin);
        await AddStaffAsync("Garson", UserRole.Waiter);
        // Eski silme akışının bıraktığı durum: kullanıcı silinmiş, üyelik satırı açık kalmış.
        User orphan = await AddStaffAsync("Eski Garson", UserRole.Waiter);
        orphan.MarkAsDeleted();
        await DbContext.SaveChangesAsync();

        var counts = await CountsAsync();

        Assert.Equal((2, 2, 2, 2), counts);
    }

    [Fact]
    public async Task AllScreens_CountInactiveUser()
    {
        await SeedAsync();
        await AddStaffAsync("Garson", UserRole.Waiter);
        User inactive = await AddStaffAsync("Pasif Kasiyer", UserRole.Cashier);
        inactive.Update(inactive.FullName, "", "", isActive: false);
        await DbContext.SaveChangesAsync();

        var counts = await CountsAsync();

        Assert.Equal((2, 2, 2, 2), counts);
    }

    [Fact]
    public async Task DeleteUser_DropsCountOnAllScreens()
    {
        await SeedAsync();
        await AddStaffAsync("Yönetici", UserRole.Admin);
        User waiter = await AddStaffAsync("Garson", UserRole.Waiter);
        Assert.Equal((2, 2, 2, 2), await CountsAsync());

        var deleted = await new DeleteUserCommandHandler(Db, Owner())
            .Handle(new DeleteUserCommand { UserId = waiter.Id }, CancellationToken.None);

        Assert.True(deleted.IsSuccess, deleted.Error);
        Assert.Equal((1, 1, 1, 1), await CountsAsync());
    }
}
