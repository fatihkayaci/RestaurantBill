using RestaurantBill.Domain.Exceptions;

namespace RestaurantBill.Domain.Entities.Platform;

/// <summary>
/// Platform (Sophram) yöneticisi: tüm restoranları yöneten proje sahibi ve ekibi. Restoran kullanıcılarından (User)
/// tamamen ayrıdır; hiçbir restoran tablosuna bağlı değildir. Girişte şifre + TOTP (2FA) zorunludur.
/// </summary>
public class PlatformAdmin : BaseEntity
{
    public const int MaxFailedAttempts = 5;
    public static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(15);
    public const int MinPasswordLength = 12;

    public string Name { get; private set; } = string.Empty;
    /// <summary>Küçük harfe çevrilmiş e-posta; tekildir.</summary>
    public string Email { get; private set; } = string.Empty;
    public string PasswordHash { get; private set; } = string.Empty;

    /// <summary>TOTP anahtarı, AES-GCM ile şifreli (PlatformAuth:EncryptionKey). Kurulum bitmeden de dolu olabilir.</summary>
    public string? TwoFactorSecretEncrypted { get; private set; }
    public bool TwoFactorEnabled { get; private set; }
    /// <summary>Kullanılmamış kurtarma kodlarının SHA-256 karmaları; her kod tek kullanımlıktır.</summary>
    public List<string> RecoveryCodeHashes { get; private set; } = [];
    /// <summary>Son kabul edilen TOTP zaman adımı: aynı kod ikinci kez kullanılamaz.</summary>
    public long? LastTotpTimeStep { get; private set; }

    public bool IsActive { get; private set; } = true;
    public int FailedLoginCount { get; private set; }
    public DateTime? LockoutUntil { get; private set; }
    public DateTime? LastLoginAt { get; private set; }
    public string? LastLoginIp { get; private set; }

    protected PlatformAdmin() { }

    public static PlatformAdmin Create(string name, string email)
    {
        if (string.IsNullOrWhiteSpace(name))
            throw new DomainException("Ad boş olamaz.");
        string normalized = NormalizeEmail(email);
        if (normalized.Length == 0 || !normalized.Contains('@'))
            throw new DomainException("Geçerli bir e-posta girin.");

        return new PlatformAdmin
        {
            Name = name.Trim(),
            Email = normalized,
            IsActive = true
        };
    }

    public static string NormalizeEmail(string? email) => (email ?? string.Empty).Trim().ToLowerInvariant();

    public static void EnsurePasswordPolicy(string? password)
    {
        if (string.IsNullOrEmpty(password) || password.Length < MinPasswordLength)
            throw new DomainException($"Şifre en az {MinPasswordLength} karakter olmalı.");
    }

    public void SetPasswordHash(string passwordHash)
    {
        if (string.IsNullOrWhiteSpace(passwordHash))
            throw new DomainException("Geçersiz şifre.");
        PasswordHash = passwordHash;
    }

    // ── Giriş kilidi ───────────────────────────────────────────────────────────────────────────────

    public bool IsLockedOut(DateTime nowUtc) => LockoutUntil is { } until && until > nowUtc;

    /// <summary>Hatalı şifre/kod. 5. hatada hesap 15 dakika kilitlenir ve sayaç sıfırlanır. Kilitlendiyse true döner.</summary>
    public bool RegisterFailedAttempt(DateTime nowUtc)
    {
        FailedLoginCount++;
        if (FailedLoginCount < MaxFailedAttempts)
            return false;

        FailedLoginCount = 0;
        LockoutUntil = nowUtc.Add(LockoutDuration);
        return true;
    }

    public void ResetFailedAttempts()
    {
        FailedLoginCount = 0;
        LockoutUntil = null;
    }

    public void RecordSuccessfulLogin(DateTime nowUtc, string? ip)
    {
        ResetFailedAttempts();
        LastLoginAt = nowUtc;
        LastLoginIp = ip;
    }

    // ── 2FA ────────────────────────────────────────────────────────────────────────────────────────

    /// <summary>Kurulum başlarken yeni (henüz doğrulanmamış) anahtar yazılır. 2FA açıksa değiştirilemez.</summary>
    public void SetPendingTwoFactorSecret(string encryptedSecret)
    {
        if (TwoFactorEnabled)
            throw new DomainException("İki adımlı doğrulama zaten kurulu.");
        if (string.IsNullOrWhiteSpace(encryptedSecret))
            throw new DomainException("Geçersiz anahtar.");
        TwoFactorSecretEncrypted = encryptedSecret;
    }

    public void EnableTwoFactor(IEnumerable<string> recoveryCodeHashes)
    {
        if (string.IsNullOrWhiteSpace(TwoFactorSecretEncrypted))
            throw new DomainException("Önce iki adımlı doğrulama kurulumu başlatılmalı.");
        TwoFactorEnabled = true;
        RecoveryCodeHashes = recoveryCodeHashes.ToList();
    }

    public void ReplaceRecoveryCodes(IEnumerable<string> recoveryCodeHashes)
    {
        RecoveryCodeHashes = recoveryCodeHashes.ToList();
    }

    /// <summary>Kod karması listede varsa siler (tek kullanımlık) ve true döner.</summary>
    public bool TryConsumeRecoveryCode(string recoveryCodeHash)
    {
        int index = RecoveryCodeHashes.FindIndex(h => string.Equals(h, recoveryCodeHash, StringComparison.OrdinalIgnoreCase));
        if (index < 0)
            return false;
        // Liste yeniden atanır: EF ilkel koleksiyondaki değişikliği güvenle görsün.
        List<string> remaining = [.. RecoveryCodeHashes];
        remaining.RemoveAt(index);
        RecoveryCodeHashes = remaining;
        return true;
    }

    /// <summary>Aynı ya da daha eski zaman adımındaki kod tekrar kullanılamaz.</summary>
    public bool TryMarkTotpStepUsed(long timeStep)
    {
        if (LastTotpTimeStep is { } last && timeStep <= last)
            return false;
        LastTotpTimeStep = timeStep;
        return true;
    }

    // ── Durum ──────────────────────────────────────────────────────────────────────────────────────

    public void Deactivate()
    {
        if (!IsActive)
            throw new DomainException("Yönetici zaten pasif.");
        IsActive = false;
    }

    public void Activate()
    {
        if (IsActive)
            throw new DomainException("Yönetici zaten aktif.");
        IsActive = true;
        ResetFailedAttempts();
    }
}
