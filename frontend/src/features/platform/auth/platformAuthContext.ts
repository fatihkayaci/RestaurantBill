import { createContext, useContext } from 'react';
import type { AdminMe, SessionResponse } from '../api/types';

export type PlatformAuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface PlatformAuthValue {
    status: PlatformAuthStatus;
    admin: AdminMe | null;
    /** Doğrulama (2FA) yanıtıyla oturumu başlatır. */
    signIn: (session: SessionResponse) => void;
    /** Sunucuda oturumu kapatır, belleği temizler. */
    signOut: () => Promise<void>;
    /** Hesap bilgileri değişince (ör. ad) yeniden çeker. */
    reloadMe: () => Promise<void>;
}

export const PlatformAuthContext = createContext<PlatformAuthValue | null>(null);

export function usePlatformAuth(): PlatformAuthValue {
    const value = useContext(PlatformAuthContext);
    if (!value) throw new Error('usePlatformAuth, PlatformAuthProvider içinde kullanılmalı.');
    return value;
}
