import { platformApi } from './platformClient';
import type {
    ActivityEntry, ActivityFilters, ActivityQuery, AdminMe, CompanyDetail, CompanyListItem, CompanyListQuery,
    CreateAdminRequest, ErrorGroup, ErrorGroupDetail, ErrorListQuery, LoginResponse, MembershipPlan, Overview, Paged,
    PanelAuditEntry, PageQuery, PlatformAdmin, PlatformSession, SlowRequest, SlowRequestQuery, SlowRequestSummary,
    TwoFactorSetupResponse, VerifyRequest, VerifyResponse,
} from './types';

// Boş/undefined parametreler sorguya hiç yazılmaz ("search=" gönderilmesin).
function clean<T extends object>(query: T): Partial<T> {
    return Object.fromEntries(
        Object.entries(query).filter(([, value]) => value !== undefined && value !== null && value !== ''),
    ) as Partial<T>;
}

const data = <T,>(promise: Promise<{ data: T }>) => promise.then(r => r.data);

export const platformAuthService = {
    login: (email: string, password: string) =>
        data(platformApi.post<LoginResponse>('/auth/login', { email, password })),
    setupTwoFactor: (challengeToken: string) =>
        data(platformApi.post<TwoFactorSetupResponse>('/auth/2fa/setup', { challengeToken })),
    verify: (body: VerifyRequest) =>
        data(platformApi.post<VerifyResponse>('/auth/2fa/verify', body)),
    logout: () => platformApi.post('/auth/logout').then(() => undefined),
    me: () => data(platformApi.get<AdminMe>('/auth/me')),
    changePassword: (currentPassword: string, newPassword: string) =>
        platformApi.post('/auth/change-password', { currentPassword, newPassword }).then(() => undefined),
    regenerateRecoveryCodes: (code: string) =>
        data(platformApi.post<{ recoveryCodes: string[] }>('/auth/recovery-codes/regenerate', { code })),
};

export const platformService = {
    // Oturumlar
    getSessions: () => data(platformApi.get<PlatformSession[]>('/sessions')),
    revokeSession: (id: string) => platformApi.delete(`/sessions/${id}`).then(() => undefined),

    // Yöneticiler
    getAdmins: () => data(platformApi.get<PlatformAdmin[]>('/admins')),
    createAdmin: (body: CreateAdminRequest) => data(platformApi.post<{ id: string }>('/admins', body)),
    deactivateAdmin: (id: string) => platformApi.post(`/admins/${id}/deactivate`).then(() => undefined),
    activateAdmin: (id: string) => platformApi.post(`/admins/${id}/activate`).then(() => undefined),

    // Panel işlem kaydı
    getAudit: (query: PageQuery) =>
        data(platformApi.get<Paged<PanelAuditEntry>>('/audit', { params: clean(query) })),

    // Genel bakış
    getOverview: () => data(platformApi.get<Overview>('/overview')),

    // Müşteriler
    getCompanies: (query: CompanyListQuery) =>
        data(platformApi.get<Paged<CompanyListItem>>('/companies', { params: clean(query) })),
    getCompany: (id: string) => data(platformApi.get<CompanyDetail>(`/companies/${id}`)),
    suspendCompany: (id: string, reason?: string) =>
        platformApi.post(`/companies/${id}/suspend`, { reason: reason || undefined }).then(() => undefined),
    reactivateCompany: (id: string) => platformApi.post(`/companies/${id}/reactivate`).then(() => undefined),

    // Üyelikler
    getMembershipPlans: () => data(platformApi.get<MembershipPlan[]>('/membership-plans')),
    createMembership: (branchId: string, body: { planType: string; startDate: string; endDate: string }) =>
        data(platformApi.post<{ id: string }>(`/branches/${branchId}/membership`, body)),
    extendMembership: (id: string, endDate: string) =>
        platformApi.post(`/memberships/${id}/extend`, { endDate }).then(() => undefined),
    cancelMembership: (id: string) => platformApi.post(`/memberships/${id}/cancel`).then(() => undefined),

    // Hareketler
    getActivity: (query: ActivityQuery) =>
        data(platformApi.get<Paged<ActivityEntry>>('/activity', { params: clean(query) })),
    getActivityFilters: () => data(platformApi.get<ActivityFilters>('/activity/filters')),

    // Hatalar
    getErrors: (query: ErrorListQuery) =>
        data(platformApi.get<Paged<ErrorGroup>>('/errors', { params: clean(query) })),
    getError: (id: string) => data(platformApi.get<ErrorGroupDetail>(`/errors/${id}`)),
    resolveError: (id: string) => platformApi.post(`/errors/${id}/resolve`).then(() => undefined),
    reopenError: (id: string) => platformApi.post(`/errors/${id}/reopen`).then(() => undefined),

    // Yavaş istekler
    getSlowSummary: (hours: number) =>
        data(platformApi.get<SlowRequestSummary[]>('/slow-requests/summary', { params: { hours } })),
    getSlowRequests: (query: SlowRequestQuery) =>
        data(platformApi.get<Paged<SlowRequest>>('/slow-requests', { params: clean(query) })),
};
