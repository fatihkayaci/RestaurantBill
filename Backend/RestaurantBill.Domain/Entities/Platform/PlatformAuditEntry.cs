namespace RestaurantBill.Domain.Entities.Platform;

/// <summary>
/// Platform yöneticilerinin panelde yaptıkları (giriş denemeleri dahil). Restoranların kendi işlem kayıtları (AuditLog)
/// ayrıdır. Hedef çoğu zaman bir restoran kaydıdır ama yabancı anahtar yoktur: kayıt, hedef silinse de kalır.
/// </summary>
public class PlatformAuditEntry : BaseEntity
{
    public Guid? AdminId { get; private set; }
    public string AdminName { get; private set; } = string.Empty;
    public string Action { get; private set; } = string.Empty;
    public string? TargetType { get; private set; }
    public string? TargetId { get; private set; }
    public string? TargetName { get; private set; }
    public string? Before { get; private set; }
    public string? After { get; private set; }
    public string? Ip { get; private set; }

    protected PlatformAuditEntry() { }

    public static PlatformAuditEntry Create(
        Guid? adminId,
        string adminName,
        string action,
        string? targetType = null,
        string? targetId = null,
        string? targetName = null,
        string? before = null,
        string? after = null,
        string? ip = null)
    {
        return new PlatformAuditEntry
        {
            AdminId = adminId,
            AdminName = Trim(string.IsNullOrWhiteSpace(adminName) ? "?" : adminName, 200)!,
            Action = Trim(action, 64)!,
            TargetType = Trim(targetType, 64),
            TargetId = Trim(targetId, 64),
            TargetName = Trim(targetName, 300),
            Before = Trim(before, 4000),
            After = Trim(after, 4000),
            Ip = Trim(ip, 64)
        };
    }

    private static string? Trim(string? value, int max)
        => string.IsNullOrEmpty(value) ? value : value.Length > max ? value[..max] : value;
}
