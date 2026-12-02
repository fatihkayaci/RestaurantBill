import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import PlatformAuthProvider from '@/features/platform/auth/PlatformAuthProvider';
import PlatformProtectedRoute from '@/features/platform/components/PlatformProtectedRoute';
import PlatformLayout from '@/features/platform/components/PlatformLayout';
import PlatformLoginPage from './LoginPage';
import PlatformOverviewPage from './OverviewPage';
import PlatformCompaniesPage from './CompaniesPage';
import PlatformCompanyDetailPage from './CompanyDetailPage';
import PlatformErrorsPage from './ErrorsPage';
import PlatformErrorDetailPage from './ErrorDetailPage';
import PlatformSlowRequestsPage from './SlowRequestsPage';
import PlatformActivityPage from './ActivityPage';
import PlatformSettingsPage from './SettingsPage';

const PLATFORM_FONTS_ID = 'platform-fonts';
const PLATFORM_FONTS_URL = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap';

// Platform paneli (/platform/*): restoran ekranlarından ayrı giriş, oturum ve istemci.
// App.tsx yalnızca ana alan adında (restoran alt alan adı yokken) bu modülü tembel yükler.
export default function PlatformApp() {
    useEffect(() => {
        const previous = document.title;
        document.title = 'Sophram Platform';
        // Panelin yazı tipleri yalnız panel açılınca yüklenir (restoran ekranları etkilenmez); bkz. index.css "platform-ui".
        const root = document.documentElement;
        root.classList.add('platform-ui');
        let fonts = document.getElementById(PLATFORM_FONTS_ID) as HTMLLinkElement | null;
        if (!fonts) {
            fonts = document.createElement('link');
            fonts.id = PLATFORM_FONTS_ID;
            fonts.rel = 'stylesheet';
            fonts.href = PLATFORM_FONTS_URL;
            document.head.appendChild(fonts);
        }
        return () => {
            document.title = previous;
            root.classList.remove('platform-ui');
        };
    }, []);

    return (
        <PlatformAuthProvider>
            <Routes>
                <Route path="login" element={<PlatformLoginPage />} />
                <Route element={<PlatformProtectedRoute><PlatformLayout /></PlatformProtectedRoute>}>
                    <Route index element={<PlatformOverviewPage />} />
                    <Route path="customers" element={<PlatformCompaniesPage />} />
                    <Route path="customers/:id" element={<PlatformCompanyDetailPage />} />
                    <Route path="errors" element={<PlatformErrorsPage />} />
                    <Route path="errors/:id" element={<PlatformErrorDetailPage />} />
                    <Route path="slow-requests" element={<PlatformSlowRequestsPage />} />
                    <Route path="activity" element={<PlatformActivityPage />} />
                    <Route path="settings" element={<PlatformSettingsPage />} />
                    <Route path="*" element={<Navigate to="/platform" replace />} />
                </Route>
            </Routes>
        </PlatformAuthProvider>
    );
}
