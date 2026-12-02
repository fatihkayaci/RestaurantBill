using RestaurantBill.Domain.Entities;

namespace RestaurantBill.Application.Common;

// "Bir şubenin çalışanı" kuralı tek yerde: silinmemiş üyelik (UserBranch) + silinmemiş kullanıcı.
// - Admin (şube yöneticisi) çalışandır; Owner'ın UserBranch satırı olmadığı için hiç sayılmaz.
// - Pasif (girişi kapatılmış) kullanıcı hâlâ çalışandır; Çalışanlar sayfasında da listelenir.
// - Sayımda bakan kişi çıkarılmaz: sayı şubenin özelliğidir, kimin baktığına göre değişmez.
//   Çalışanlar listesi giriş yapan kişiyi ayrıca çıkarır (kendini düzenleyemez/silemez).
// Çalışanlar listesi, Şubeler/Ayarlar kartları, Şirket Genel Bakış ve platform şirket detayı bu kuralı kullanır.
public static class StaffScope
{
    public static IQueryable<UserBranch> CurrentStaff(this IQueryable<UserBranch> query)
        => query.Where(ub => !ub.IsDeleted && !ub.User.IsDeleted);
}
