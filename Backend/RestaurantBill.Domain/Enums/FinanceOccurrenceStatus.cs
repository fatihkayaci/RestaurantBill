namespace RestaurantBill.Domain.Enums;

// Tekrarlayan tanımın bir vadesinin durumu. Sabit tutarlı tanımda vade doğrudan Yazildi olur; değişken tutarlıda
// Bekliyor'dan yöneticinin onayıyla Yazildi'ya ya da "bu dönem yok" ile Atlandi'ya geçer.
public enum FinanceOccurrenceStatus
{
    Bekliyor = 1,
    Yazildi = 2,
    Atlandi = 3
}
