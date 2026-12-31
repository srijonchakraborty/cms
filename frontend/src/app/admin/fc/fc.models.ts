export type FcShopPlan = 'trial' | 'starter' | 'growth';
export type FcEffectiveRole = 'owner' | 'moderator' | 'viewer';
export type FcMemberRole = 'owner' | 'moderator';

export interface FcShop {
  id: string;
  tenantId: string;
  siteId: string | null;
  ownerCmsUserId: string;
  name: string;
  dhakaFeeBdt: number;
  outsideFeeBdt: number;
  dupWindowHours: number;
  plan: FcShopPlan;
  trialEndsAt: string;
  subscriptionEnds: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FcCourierStatus {
  provider: string;
  isConfigured: boolean;
  isValid: boolean;
  hasWebhookToken: boolean;
  authErrorCount: number;
  lastAuthErrorAt: string | null;
  updatedAt: string | null;
}

export interface FcShopOverview {
  shop: FcShop;
  role: FcEffectiveRole;
  courier: FcCourierStatus;
}

export interface FcShopMember {
  id: string;
  tenantId: string;
  shopId: string;
  cmsUserId: string;
  displayName: string;
  role: FcMemberRole;
  isActive: boolean;
  createdAt: string;
}

export interface CreateFcShopPayload {
  name: string;
  siteId?: string | null;
  dhakaFeeBdt: number;
  outsideFeeBdt: number;
  dupWindowHours?: number;
}

export interface UpdateFcShopPayload {
  name?: string;
  siteId?: string | null;
  dhakaFeeBdt?: number;
  outsideFeeBdt?: number;
  dupWindowHours?: number;
}

export interface UpdateSteadfastPayload {
  apiKey: string;
  secretKey: string;
}

export interface WebhookTokenResponse {
  webhookPath: string;
  bearerToken: string;
  courier: FcCourierStatus;
}

export interface UpsertFcTeamMemberPayload {
  cmsUserId: string;
  displayName?: string;
  role: FcMemberRole;
  isActive: boolean;
}
