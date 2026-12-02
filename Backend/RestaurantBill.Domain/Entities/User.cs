using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Domain.Entities
{
    public class User : BaseEntity
    {
        public string FullName { get; private set; } = string.Empty;
        public string Email { get; private set; }= string.Empty;
        public string PhoneNumber { get; private set; }= string.Empty;
        public string PasswordHash { get; private set; } = string.Empty;
        public bool IsActive { get; private set; } = true;
        public bool IsPhoneVerified { get; private set; } = false;
        public bool IsEmailVerified { get; private set; } = false;
        // Genel Bakış'ta görünen kartlar, sırasıyla. null = kullanıcı hiç düzenlemedi, varsayılan düzen kullanılır.
        public List<string>? DashboardCards { get; private set; }
        // Şirket Genel Bakış'ındaki (sahip paneli) kartların sırası. null = varsayılan sıra.
        public List<string>? OwnerDashboardWidgets { get; private set; }

        protected User() { }

        public void SetDashboardCards(List<string>? cards)
        {
            DashboardCards = cards;
        }

        public void SetOwnerDashboardWidgets(List<string>? widgets)
        {
            OwnerDashboardWidgets = widgets;
        }

        public static User Create(string fullName, string email, string phoneNumber)
        {
            if (string.IsNullOrWhiteSpace(fullName))
                throw new DomainException("Ad soyad boş bırakılamaz.");

            return new User
            {
                FullName = fullName,
                Email = email,
                PhoneNumber = phoneNumber
            };
        }

        public void Update(string fullName, string email, string phoneNumber, bool isActive)
        {
            if (string.IsNullOrWhiteSpace(fullName))
                throw new DomainException("Ad soyad boş bırakılamaz.");

            FullName = fullName;
            Email = email;
            PhoneNumber = phoneNumber;
            IsActive = isActive;
        }

        // Kullanıcıyı siler; şube üyelikleri de silinir ki şube çalışan sayılarında "yetim" satır kalmasın.
        // memberships kullanıcının tüm şube üyelikleri olmalı (yalnızca isteği yapanın erişebildikleri değil).
        public void Delete(IEnumerable<UserBranch> memberships)
        {
            List<UserBranch> list = memberships?.ToList() ?? [];
            if (list.Any(m => m.UserId != Id))
                throw new DomainException("Üyelik bu kullanıcıya ait değil.");

            foreach (UserBranch membership in list.Where(m => !m.IsDeleted))
                membership.MarkAsDeleted();

            MarkAsDeleted();
        }

        public void SetPasswordHash(string passwordHash)
        {
            PasswordHash = passwordHash;
        }

        public void MarkPhoneVerified()
        {
            IsPhoneVerified = true;
        }

        public void MarkEmailVerified()
        {
            IsEmailVerified = true;
        }
    }
}
