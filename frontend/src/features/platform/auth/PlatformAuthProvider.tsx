import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { refreshPlatformSession, setPlatformSession, subscribePlatformSession } from '../api/platformClient';
import { platformAuthService } from '../api/platformService';
import type { AdminMe, SessionResponse } from '../api/types';
import { PlatformAuthContext, type PlatformAuthStatus, type PlatformAuthValue } from './platformAuthContext';

// Açılışta refresh çereziyle oturumu geri getirir; token yalnızca platformClient'ın belleğinde.
export default function PlatformAuthProvider({ children }: { children: ReactNode }) {
    const [status, setStatus] = useState<PlatformAuthStatus>('loading');
    const [admin, setAdmin] = useState<AdminMe | null>(null);

    useEffect(() => {
        // İstemci oturumu yenilediğinde ya da düştüğünde durum buraya yansır.
        const unsubscribe = subscribePlatformSession(next => {
            setAdmin(next);
            setStatus(next ? 'authenticated' : 'anonymous');
        });
        // StrictMode'da iki kez çağrılsa da refreshPlatformSession tek istek atar.
        refreshPlatformSession();
        return unsubscribe;
    }, []);

    const signIn = useCallback((session: SessionResponse) => setPlatformSession(session), []);

    const signOut = useCallback(async () => {
        try {
            await platformAuthService.logout();
        } catch {
            // Sunucuya ulaşılamasa da yerel oturum kapanır.
        }
        setPlatformSession(null);
    }, []);

    const reloadMe = useCallback(async () => {
        const me = await platformAuthService.me();
        setAdmin(me);
    }, []);

    const value = useMemo<PlatformAuthValue>(
        () => ({ status, admin, signIn, signOut, reloadMe }),
        [status, admin, signIn, signOut, reloadMe],
    );

    return <PlatformAuthContext.Provider value={value}>{children}</PlatformAuthContext.Provider>;
}
