using System.Security.Cryptography;
using System.Text;

namespace RestaurantBill.Application.Common.Platform;

/// <summary>2FA kurtarma kodları: 10 adet "xxxx-xxxx", yalnızca SHA-256 karmaları saklanır, her biri tek kullanımlık.</summary>
public static class RecoveryCodes
{
    public const int Count = 10;
    // Karışan karakterler (0/o, 1/l/i) çıkarıldı.
    private const string Alphabet = "abcdefghjkmnpqrstuvwxyz23456789";

    public static List<string> Generate(int count = Count)
    {
        List<string> codes = new(count);
        for (int i = 0; i < count; i++)
        {
            char[] chars = new char[8];
            for (int j = 0; j < chars.Length; j++)
                chars[j] = Alphabet[RandomNumberGenerator.GetInt32(Alphabet.Length)];
            codes.Add($"{new string(chars, 0, 4)}-{new string(chars, 4, 4)}");
        }
        return codes;
    }

    /// <summary>Boşluk/tire ve büyük-küçük harf farkı yok sayılır.</summary>
    public static string Hash(string code)
    {
        string normalized = new((code ?? string.Empty).Where(char.IsLetterOrDigit).Select(char.ToLowerInvariant).ToArray());
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(normalized)));
    }
}
