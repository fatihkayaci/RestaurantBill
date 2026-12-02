using RestaurantBill.Domain.Entities;
using RestaurantBill.Domain.Enums;
using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Domain.Tests.Entities;

public class UserTests
{
    public class Create
    {
        [Fact]
        public void WithValidParameters_ReturnsUser()
        {
            User user = User.Create("Fatih Kayacı", "f@mail.com", "05001234567");

            Assert.Equal("Fatih Kayacı", user.FullName);
            Assert.Equal("f@mail.com", user.Email);
            Assert.Equal("05001234567", user.PhoneNumber);
        }
        [Fact]
        public void WithEmptyEmailAndPhone_Succeeds()
        {
            User user = User.Create("Fatih", "", "");

            Assert.Equal(string.Empty, user.Email);
            Assert.Equal(string.Empty, user.PhoneNumber);
        }

        [Theory]
        [InlineData("")]
        [InlineData("   ")]
        public void WithEmptyFullName_ThrowsDomainException(string invalidName)
        {
            Assert.Throws<DomainException>(() =>
                User.Create(invalidName, "", ""));
        }
    }

    public class Update
    {
        [Fact]
        public void WithValidParameters_UpdatesFields()
        {
            User user = User.Create("Eski Ad", "", "");

            user.Update("Yeni Ad", "y@mail.com", "05009999999", false);

            Assert.Equal("Yeni Ad", user.FullName);
            Assert.Equal("y@mail.com", user.Email);
            Assert.Equal("05009999999", user.PhoneNumber);
            Assert.False(user.IsActive);
        }

        [Theory]
        [InlineData("")]
        [InlineData("   ")]
        public void WithEmptyFullName_ThrowsDomainException(string invalidName)
        {
            User user = User.Create("Fatih", "", "");

            Assert.Throws<DomainException>(() =>
                user.Update(invalidName, "", "", true));
        }
    }

    public class SetPasswordHash
    {
        [Fact]
        public void SetsPasswordHash()
        {
            User user = User.Create("Fatih", "", "");

            user.SetPasswordHash("hashed_password_123");

            Assert.Equal("hashed_password_123", user.PasswordHash);
        }
    }

    public class Verification
    {
        [Fact]
        public void NewUser_StartsUnverified()
        {
            User user = User.Create("Fatih", "", "");

            Assert.False(user.IsPhoneVerified);
            Assert.False(user.IsEmailVerified);
        }

        [Fact]
        public void MarkPhoneVerified_SetsIsPhoneVerified()
        {
            User user = User.Create("Fatih", "", "");

            user.MarkPhoneVerified();

            Assert.True(user.IsPhoneVerified);
            Assert.False(user.IsEmailVerified);
        }

        [Fact]
        public void MarkEmailVerified_SetsIsEmailVerified()
        {
            User user = User.Create("Fatih", "", "");

            user.MarkEmailVerified();

            Assert.True(user.IsEmailVerified);
            Assert.False(user.IsPhoneVerified);
        }
    }

    public class Delete
    {
        private static User NewUser(string name)
        {
            User user = User.Create(name, "", "");
            typeof(BaseEntity).GetProperty(nameof(BaseEntity.Id))!.SetValue(user, Guid.NewGuid());
            return user;
        }

        [Fact]
        public void MarksUserAndAllMembershipsAsDeleted()
        {
            User user = NewUser("Garson");
            UserBranch first = UserBranch.Create(user, Branch.Create("Merkez"), "garson", null, UserRole.Waiter);
            UserBranch second = UserBranch.Create(user, Branch.Create("Teras"), "garson", null, UserRole.Waiter);

            user.Delete([first, second]);

            Assert.True(user.IsDeleted);
            Assert.True(first.IsDeleted);
            Assert.True(second.IsDeleted);
        }

        [Fact]
        public void WithoutMemberships_MarksUserAsDeleted()
        {
            User user = NewUser("Garson");

            user.Delete([]);

            Assert.True(user.IsDeleted);
        }

        [Fact]
        public void WithMembershipOfAnotherUser_ThrowsAndChangesNothing()
        {
            User user = NewUser("Garson");
            User other = NewUser("Başkası");
            UserBranch foreign = UserBranch.Create(other, Branch.Create("Merkez"), "baskasi", null, UserRole.Waiter);

            Assert.Throws<DomainException>(() => user.Delete([foreign]));

            Assert.False(user.IsDeleted);
            Assert.False(foreign.IsDeleted);
        }
    }
}
