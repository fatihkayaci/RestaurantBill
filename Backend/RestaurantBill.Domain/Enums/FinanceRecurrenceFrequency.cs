namespace RestaurantBill.Domain.Enums;

// Tekrarlayan gelir/gider tanımının sıklığı. Haftalık: haftanın günü; aylık: ayın günü (ay o günü içermiyorsa ayın son
// günü); yıllık: ay + gün (29 Şubat artık olmayan yılda 28 Şubat).
public enum FinanceRecurrenceFrequency
{
    Haftalik = 1,
    Aylik = 2,
    Yillik = 3
}
