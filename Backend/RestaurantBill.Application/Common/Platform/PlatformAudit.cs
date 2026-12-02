using System.Text.Json;
using RestaurantBill.Application.Interfaces;
using RestaurantBill.Domain.Entities.Platform;

namespace RestaurantBill.Application.Common.Platform;

/// <summary>Panelde yapılan her değiştirici işlem için PlatformAuditEntry ekler (SaveChanges çağıranındır).</summary>
public static class PlatformAudit
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static void Add(IAppDbContext db, PlatformActor actor, string action,
        string? targetType = null, string? targetId = null, string? targetName = null,
        object? before = null, object? after = null)
    {
        db.PlatformAuditEntries.Add(PlatformAuditEntry.Create(
            actor.AdminId, actor.Name, action, targetType, targetId, targetName,
            Serialize(before), Serialize(after), actor.Ip));
    }

    private static string? Serialize(object? value) => value switch
    {
        null => null,
        string s => s,
        _ => JsonSerializer.Serialize(value, JsonOptions)
    };
}

/// <summary>İşlemi yapan yönetici (controller token'dan doldurur).</summary>
public sealed record PlatformActor(Guid? AdminId, string Name, Guid SessionId, string? Ip, string? UserAgent);
