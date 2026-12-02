import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { usePlatformAuth } from '../auth/platformAuthContext';
import { PLATFORM_LOGIN_PATH } from '../api/platformClient';

// Oturum yoksa girişe; dönüş adresi ?returnTo= ile taşınır.
export default function PlatformProtectedRoute({ children }: { children: ReactNode }) {
    const { status } = usePlatformAuth();
    const location = useLocation();

    if (status === 'loading') {
        return (
            <div role="status" className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
                Oturum kontrol ediliyor...
            </div>
        );
    }
    if (status === 'anonymous') {
        const from = `${location.pathname}${location.search}`;
        return <Navigate to={`${PLATFORM_LOGIN_PATH}?returnTo=${encodeURIComponent(from)}`} replace />;
    }
    return <>{children}</>;
}
