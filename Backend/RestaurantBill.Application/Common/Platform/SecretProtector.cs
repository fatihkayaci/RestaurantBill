using System.Security.Cryptography;
using System.Text;

namespace RestaurantBill.Application.Common.Platform;

/// <summary>
/// Küçük sırları (TOTP anahtarı) AES-256-GCM ile şifreler. Biçim: base64(nonce[12] | tag[16] | şifreli metin).
/// Data Protection kullanılmaz: docker'da anahtar halkası kalıcı değil; anahtar ayardan (PlatformAuth:EncryptionKey) gelir.
/// </summary>
public sealed class SecretProtector
{
    private const int NonceSize = 12;
    private const int TagSize = 16;
    private readonly byte[] _key;

    public SecretProtector(string base64Key)
    {
        byte[] key;
        try
        {
            key = Convert.FromBase64String(base64Key ?? string.Empty);
        }
        catch (FormatException)
        {
            throw new InvalidOperationException("PlatformAuth:EncryptionKey geçerli bir base64 değil.");
        }
        if (key.Length != 32)
            throw new InvalidOperationException("PlatformAuth:EncryptionKey 32 bayt (base64) olmalı. Üretmek için: openssl rand -base64 32");
        _key = key;
    }

    public string Protect(string plaintext)
    {
        byte[] plain = Encoding.UTF8.GetBytes(plaintext);
        byte[] nonce = RandomNumberGenerator.GetBytes(NonceSize);
        byte[] cipher = new byte[plain.Length];
        byte[] tag = new byte[TagSize];
        using (AesGcm aes = new(_key, TagSize))
            aes.Encrypt(nonce, plain, cipher, tag);

        byte[] result = new byte[NonceSize + TagSize + cipher.Length];
        nonce.CopyTo(result, 0);
        tag.CopyTo(result, NonceSize);
        cipher.CopyTo(result, NonceSize + TagSize);
        return Convert.ToBase64String(result);
    }

    public string Unprotect(string protectedValue)
    {
        byte[] data = Convert.FromBase64String(protectedValue);
        if (data.Length < NonceSize + TagSize)
            throw new CryptographicException("Şifreli değer bozuk.");

        ReadOnlySpan<byte> nonce = data.AsSpan(0, NonceSize);
        ReadOnlySpan<byte> tag = data.AsSpan(NonceSize, TagSize);
        ReadOnlySpan<byte> cipher = data.AsSpan(NonceSize + TagSize);
        byte[] plain = new byte[cipher.Length];
        using (AesGcm aes = new(_key, TagSize))
            aes.Decrypt(nonce, cipher, tag, plain);
        return Encoding.UTF8.GetString(plain);
    }
}
