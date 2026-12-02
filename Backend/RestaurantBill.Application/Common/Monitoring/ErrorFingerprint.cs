using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace RestaurantBill.Application.Common.Monitoring;

/// <summary>
/// Hata gruplama: aynı hatanın tekrarları tek grupta toplansın diye mesajdaki değişken kısımlar (GUID, sayı, uzun
/// onaltılık değerler, tırnak içi değerler değil) maskelenir. Parmak izi = SHA-256(kaynak | tip | mesaj | rota şablonu).
/// </summary>
public static partial class ErrorFingerprint
{
    [GeneratedRegex(@"\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b")]
    private static partial Regex GuidRegex();

    [GeneratedRegex(@"\b0x[0-9a-fA-F]+\b|\b[0-9a-fA-F]{16,}\b")]
    private static partial Regex HexRegex();

    [GeneratedRegex(@"\d+")]
    private static partial Regex NumberRegex();

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespaceRegex();

    public static string NormalizeMessage(string? message)
    {
        if (string.IsNullOrWhiteSpace(message))
            return string.Empty;

        string text = message.Length > 2000 ? message[..2000] : message;
        text = GuidRegex().Replace(text, "{guid}");
        text = HexRegex().Replace(text, "{hex}");
        text = NumberRegex().Replace(text, "{n}");
        text = WhitespaceRegex().Replace(text, " ").Trim();
        return text.Length > 500 ? text[..500] : text;
    }

    /// <summary>Ham yolu (ör. tarayıcı adresi) şablona yaklaştırır: /orders/5f0c... → /orders/{guid}.</summary>
    public static string? NormalizePath(string? path)
    {
        if (string.IsNullOrWhiteSpace(path))
            return null;
        string text = GuidRegex().Replace(path, "{guid}");
        text = NumberRegex().Replace(text, "{n}");
        return text.Length > 500 ? text[..500] : text;
    }

    public static string Compute(string source, string? exceptionType, string? message, string? path)
    {
        string raw = string.Join('|', source, exceptionType ?? string.Empty, NormalizeMessage(message), path ?? string.Empty);
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
    }
}
