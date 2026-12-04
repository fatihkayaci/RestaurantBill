using System.Security.Cryptography;

namespace RestaurantBill.Domain.Shared;

// Paket siparişin müşteriye söylenen/SMS'le gönderilen takip kodu: 8 karakter, karışan harf ve rakamlar (0/O, 1/I/L)
// yoktur. Veritabanında tiresiz büyük harf saklanır, ekranda "K7QM-2XRP" diye gösterilir. Gizli bağlantıdan
// (AccessToken) kısadır; tahmin denemeleri sıkı rate-limit ve son günlerin siparişleriyle sınırlanır.
public static class TrackingCode
{
    public const int Length = 8;
    public const string Alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

    public static string New()
    {
        Span<char> chars = stackalloc char[Length];
        for (int i = 0; i < Length; i++)
            chars[i] = Alphabet[RandomNumberGenerator.GetInt32(Alphabet.Length)];
        return new string(chars);
    }

    /// <summary>Kullanıcının yazdığını saklanan biçime çevirir (tire/boşluk atılır, büyük harf); geçersizse boş.</summary>
    public static string Normalize(string? input)
    {
        if (string.IsNullOrWhiteSpace(input))
            return string.Empty;

        Span<char> buffer = stackalloc char[Length];
        int count = 0;
        foreach (char raw in input)
        {
            if (raw is '-' or ' ' or '\t' or '‐' or '‑' or '‒' or '–' or '—')
                continue;
            char c = char.ToUpperInvariant(raw);
            if (count >= Length || Alphabet.IndexOf(c) < 0)
                return string.Empty;
            buffer[count++] = c;
        }
        return count == Length ? new string(buffer) : string.Empty;
    }

    /// <summary>"K7QM2XRP" → "K7QM-2XRP".</summary>
    public static string Format(string? code)
        => string.IsNullOrEmpty(code) || code.Length != Length ? code ?? string.Empty : $"{code[..4]}-{code[4..]}";
}
