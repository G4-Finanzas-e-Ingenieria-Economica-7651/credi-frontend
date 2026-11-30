import { CurrencyCode, UserRole } from './domain.models';

/**
 * Lifecycle status of a public store affiliation request.
 */
export type StoreAffiliationStatus =
  | 'PENDIENTE_VERIFICACION'
  | 'PENDIENTE_REVISION'
  | 'APROBADA'
  | 'RECHAZADA';

/**
 * Type of self-service or recovery account request tracked in Credi.
 */
export type AccountRequestType = 'RECUPERACION_CLAVE' | 'BAJA_CUENTA';

/**
 * Resolution status of a tracked account request.
 */
export type AccountRequestStatus = 'PENDIENTE' | 'ATENDIDA' | 'RECHAZADA';

/**
 * Request payload sent to POST /api/public/affiliations.
 */
export interface CreateStoreAffiliationRequest {
  ruc: string;
  legalName: string;
  commercialName: string;
  category: string;
  address: string;
  phone: string;
  ownerFullName: string;
  ownerDni: string;
  ownerEmail: string;
}

/**
 * Response returned when creating a public store affiliation request.
 */
export interface CreateStoreAffiliationResponse {
  trackingCode: string;
  status: StoreAffiliationStatus;
  demoVerificationCode: string;
  message: string;
  slaHours: number;
  createdAt: string;
}

/**
 * Public or admin view of a store affiliation request.
 */
export interface StoreAffiliationStatusResponse {
  id?: string;
  trackingCode: string;
  commercialName: string;
  legalName: string;
  ruc: string;
  category?: string;
  address?: string;
  phone?: string;
  ownerFullName: string;
  ownerDni?: string;
  ownerEmail: string;
  status: StoreAffiliationStatus;
  verified: boolean;
  resolutionNote: string | null;
  slaHours: number;
  createdAt: string;
  resolvedAt: string | null;
  demoVerificationCode?: string;
  message?: string;
}

/**
 * Response returned when resending the 6-digit verification OTP for a pending store affiliation.
 */
export interface ResendStoreAffiliationCodeResponse extends StoreAffiliationStatusResponse {
  demoVerificationCode?: string;
  message?: string;
}

/**
 * Request payload sent to POST /api/public/affiliations/{code}/verify.
 */
export interface VerifyStoreAffiliationRequest {
  code: string;
}

/**
 * Response returned when System Admin approves a verified store affiliation.
 */
export interface ApproveStoreAffiliationResponse {
  affiliationId: string;
  trackingCode: string;
  storeId: string;
  storeName: string;
  adminEmail: string;
  temporaryPassword: string;
  status: StoreAffiliationStatus;
}

/**
 * Request payload for rejecting a store affiliation in System Admin.
 */
export interface RejectStoreAffiliationRequest {
  reason: string;
}

/**
 * Extended password recovery response returned by POST /api/auth/recover-request.
 */
export interface RecoverPasswordTrackingResponse {
  message: string;
  supportNote?: string;
  trackingCode?: string;
  supportChannel?: string;
  slaHours?: number;
}

/**
 * Non-enumerating public status lookup response for GET /api/public/account-requests/{code}.
 */
export interface PublicAccountRequestStatus {
  trackingCode: string;
  type: AccountRequestType;
  status: AccountRequestStatus;
  supportChannel: string;
  slaHours: number;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

/**
 * Admin view of an account recovery or deactivation request.
 */
export interface AdminAccountRequestItem {
  id: string;
  trackingCode: string;
  type: AccountRequestType;
  identifier: string;
  userId: string | null;
  userFullName?: string | null;
  storeId: string | null;
  storeName?: string | null;
  reason: string | null;
  pendingObligationsAmount: number;
  currency?: string;
  status: AccountRequestStatus;
  supportChannel: string;
  slaHours: number;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

/**
 * Request payload for POST /api/admin/users/requests/{id}/resolve.
 */
export interface ResolveAccountRequestPayload {
  status: 'ATENDIDA' | 'RECHAZADA';
  resolutionNote: string;
}

/**
 * Authenticated user self-service profile and obligations summary from GET /api/account/me.
 */
export interface AccountProfileResponse {
  userId: string;
  role: UserRole;
  identifier: string;
  fullName: string;
  email: string;
  phone: string | null;
  address: string | null;
  storeName: string | null;
  documentNumber: string | null;
  pendingObligationsAmount: number;
  currency: CurrencyCode;
  canRequestClosure: boolean;
  blockingReason: string | null;
  activeClosureTrackingCode: string | null;
  dataRetentionNotice: string;
}

/**
 * Request payload for PUT /api/account/me.
 */
export interface UpdateAccountProfileRequest {
  fullName: string;
  phone: string;
  address: string;
}

/**
 * Request payload for POST /api/account/me/deactivation-request.
 */
export interface DeactivationRequestPayload {
  reason: string;
}

/**
 * Confirmation returned after submitting a debt-free account deactivation request.
 */
export interface DeactivationRequestResponse {
  trackingCode: string;
  status: AccountRequestStatus;
  slaHours: number;
  message: string;
}
