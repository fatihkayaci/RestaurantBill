namespace RestaurantBill.Domain.Entities.Platform;

/// <summary>
/// Bir hata grubunun saatlik görülme sayısı (UTC saat başı). Genel bakıştaki 24 saatlik eğri ve hata detayındaki
/// günlük sayılar buradan toplanır.
/// </summary>
public class ErrorHourlyCount : BaseEntity
{
    public Guid GroupId { get; private set; }
    public DateTime HourStart { get; private set; }
    public int Count { get; private set; }

    protected ErrorHourlyCount() { }

    public static ErrorHourlyCount Create(Guid groupId, DateTime hourStartUtc, int count)
        => new() { GroupId = groupId, HourStart = TruncateToHour(hourStartUtc), Count = count };

    public void Add(int count) => Count += count;

    public static DateTime TruncateToHour(DateTime utc)
        => new(utc.Year, utc.Month, utc.Day, utc.Hour, 0, 0, DateTimeKind.Utc);
}
