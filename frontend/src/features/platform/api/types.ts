// Platform paneli API tipleri. Kaynak: platform-api-contract.md (backend ile ortak sözleşme).
// Tarihler ISO-8601 UTC metin olarak gelir.

export interface Paged<T> {
    items: T[];
    total: number;
    page: number;
    pageSize: number;
}

export interface PageQuery {
    page?: number;
    pageSize?: number;
}

// ---------- Kimlik ----------

export interface AdminMe {
    id: string;
    name: string;
    email: string;
    lastLoginAt: string | null;
    lastLoginIp: string | null;
}

export interface LoginResponse {
    challengeToken: string;
    twoFactorSetupRequired: boolean;
}

export interface TwoFactorSetupResponse {
    otpauthUri: string;
    secret: string;
}

export interface VerifyRequest {
    challengeToken: string;
    code?: string;
    recoveryCode?: string;
}

export interface SessionResponse {
    accessToken: string;
    expiresAt: string;
    admin: AdminMe;
}

export interface VerifyResponse extends SessionResponse {
    /** Yalnızca 2FA ilk kez kurulduğunda bir kez döner. */
    recoveryCodes?: string[];
}

export interface PlatformSession {
    id: string;
    userAgent: string | null;
    ip: string | null;
    createdAt: string;
    lastUsedAt: string | null;
    expiresAt: string;
    isCurrent: boolean;
}

export interface PlatformAdmin {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
    twoFactorEnabled: boolean;
    lastLoginAt: string | null;
    createdAt: string;
}

export interface CreateAdminRequest {
    name: string;
    email: string;
    password: string;
}

export type PanelAuditAction =
    | 'login' | 'login_failed'
    | 'company.suspend' | 'company.reactivate'
    | 'membership.extend' | 'membership.create' | 'membership.cancel'
    | 'admin.create' | 'admin.deactivate' | 'admin.activate'
    | 'error.resolve' | 'error.reopen'
    | 'session.revoke' | 'password.change';

export interface PanelAuditEntry {
    id: string;
    adminName: string | null;
    /** Bilinen kodlar PanelAuditAction'da; bilinmeyen kod ham gösterilir. */
    action: string;
    targetType: string | null;
    targetId: string | null;
    targetName: string | null;
    before: string | null;
    after: string | null;
    ip: string | null;
    createdAt: string;
}

// ---------- Hatalar ----------

export type ErrorSource = 'backend' | 'frontend' | 'job';
export type ErrorLevel = 'error' | 'fatal';
export type ErrorStatusFilter = 'open' | 'resolved' | 'all';

export interface ErrorGroup {
    id: string;
    source: ErrorSource;
    level: ErrorLevel;
    exceptionType: string | null;
    message: string;
    method: string | null;
    /** Rota şablonu, ör. /api/order/{id} */
    path: string | null;
    statusCode: number | null;
    companyId: string | null;
    companyName: string | null;
    count: number;
    firstSeenAt: string;
    lastSeenAt: string;
    isResolved: boolean;
    resolvedAt: string | null;
}

export interface ErrorGroupDetail extends ErrorGroup {
    stackTrace: string | null;
    lastUrl: string | null;
    lastUserAgent: string | null;
    lastUserName: string | null;
    lastIp: string | null;
    lastTraceId: string | null;
    /** Son 14 gün; date "YYYY-MM-DD". */
    dailyCounts: { date: string; count: number }[];
}

export interface ErrorListQuery extends PageQuery {
    status?: ErrorStatusFilter;
    source?: ErrorSource;
    companyId?: string;
    search?: string;
}

// ---------- Genel bakış ----------

export interface ExpiringMembership {
    companyId: string;
    companyName: string;
    branchId: string;
    branchName: string;
    endDate: string;
}

export interface Overview {
    companies: { total: number; active: number; closed: number };
    branches: number;
    memberships: { active: number; expiringIn7Days: number; expired: number };
    errors: { last24h: number; openGroups: number };
    slowRequests: { last24h: number };
    health: { database: 'ok' | 'down'; uptimeSeconds: number; version: string | null; serverTimeUtc: string };
    /** Son 24 saat, saat başı, 24 eleman. */
    errorTrend: { hour: string; count: number }[];
    expiringMemberships: ExpiringMembership[];
    recentErrors: ErrorGroup[];
}

// ---------- Müşteriler ----------

export type MembershipState = 'active' | 'expiring' | 'expired' | 'none';
export type CompanyStatusFilter = 'all' | 'active' | 'closed';

export interface CompanyListItem {
    id: string;
    name: string;
    slug: string | null;
    ownerName: string | null;
    ownerEmail: string | null;
    ownerPhone: string | null;
    branchCount: number;
    createdAt: string;
    closedAt: string | null;
    deletionScheduledAt: string | null;
    /** Şubelerdeki aktif üyeliklerin en erken biteni. */
    membershipEndsAt: string | null;
    membershipState: MembershipState;
    lastOrderAt: string | null;
}

export interface CompanyListQuery extends PageQuery {
    search?: string;
    status?: CompanyStatusFilter;
}

export type MembershipStatus = 'Active' | 'Cancelled' | 'Expired';

export interface BranchMembership {
    id: string;
    planType: string;
    status: MembershipStatus;
    startDate: string;
    endDate: string;
}

export interface CompanyBranch {
    id: string;
    name: string;
    staffCount: number;
    tableCount: number;
    lastOrderAt: string | null;
    ordersLast30Days: number;
    revenueLast30Days: number;
    membership: BranchMembership | null;
}

export interface CompanyDetail {
    id: string;
    name: string;
    slug: string | null;
    createdAt: string;
    closedAt: string | null;
    deletionScheduledAt: string | null;
    owner: { id: string; name: string | null; email: string | null; phone: string | null } | null;
    branches: CompanyBranch[];
    recentErrors: ErrorGroup[];
}

export interface MembershipPlan {
    value: string;
    label: string;
}

// ---------- Hareketler ----------

export interface ActivityEntry {
    id: string;
    createdAt: string;
    companyId: string | null;
    companyName: string | null;
    branchId: string | null;
    branchName: string | null;
    actorName: string | null;
    category: string;
    severity: string;
    action: string;
    message: string;
    entityType: string | null;
    entityId: string | null;
}

export interface ActivityQuery extends PageQuery {
    companyId?: string;
    severity?: string;
    category?: string;
    search?: string;
}

export interface ActivityFilters {
    categories: string[];
    severities: string[];
}

// ---------- Yavaş istekler ----------

export interface SlowRequestSummary {
    method: string;
    path: string;
    count: number;
    avgMs: number;
    p95Ms: number;
    maxMs: number;
    lastSeenAt: string;
}

export interface SlowRequest {
    id: string;
    method: string;
    path: string;
    rawPath: string | null;
    durationMs: number;
    statusCode: number | null;
    companyName: string | null;
    createdAt: string;
}

export interface SlowRequestQuery extends PageQuery {
    path?: string;
}

// ---------- Tarayıcı hataları (platform dışı, anonim) ----------

export interface ClientErrorReport {
    message: string;
    stack?: string;
    componentStack?: string;
    url: string;
    userAgent?: string;
}
