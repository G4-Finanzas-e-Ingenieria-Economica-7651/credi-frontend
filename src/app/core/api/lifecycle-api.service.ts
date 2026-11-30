import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AccountProfileResponse,
  AdminAccountRequestItem,
  ApproveStoreAffiliationResponse,
  CreateStoreAffiliationRequest,
  CreateStoreAffiliationResponse,
  DeactivationRequestPayload,
  DeactivationRequestResponse,
  PublicAccountRequestStatus,
  RejectStoreAffiliationRequest,
  ResendStoreAffiliationCodeResponse,
  ResolveAccountRequestPayload,
  StoreAffiliationStatusResponse,
  UpdateAccountProfileRequest,
  VerifyStoreAffiliationRequest,
} from '../models/lifecycle.models';

/**
 * API client for public store onboarding, request tracking, self-service profile, and admin review.
 */
@Injectable({ providedIn: 'root' })
export class LifecycleApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  /**
   * Submits a new public store affiliation request via POST /api/public/affiliations.
   *
   * @param payload Store, owner, and contact registration details.
   * @returns Observable emitting tracking code and demo OTP verification code.
   */
  public submitStoreAffiliation(
    payload: CreateStoreAffiliationRequest,
  ): Observable<CreateStoreAffiliationResponse> {
    return this.http.post<CreateStoreAffiliationResponse>(
      `${this.baseUrl}/public/affiliations`,
      payload,
    );
  }

  /**
   * Verifies the 6-digit OTP code for a pending store affiliation request.
   *
   * @param trackingCode Affiliation tracking code (AFI-...).
   * @param payload Six-digit verification code.
   * @returns Observable emitting the updated StoreAffiliationStatusResponse.
   */
  public verifyStoreAffiliation(
    trackingCode: string,
    payload: VerifyStoreAffiliationRequest,
  ): Observable<StoreAffiliationStatusResponse> {
    const safeCode = encodeURIComponent(trackingCode.trim());
    return this.http.post<StoreAffiliationStatusResponse>(
      `${this.baseUrl}/public/affiliations/${safeCode}/verify`,
      payload,
    );
  }

  /**
   * Resends (rotates) the 6-digit OTP verification code for a pending store affiliation request.
   *
   * @param trackingCode Affiliation tracking code (AFI-...).
   * @returns Observable emitting the updated affiliation status and demo verification code.
   */
  public resendStoreAffiliationCode(
    trackingCode: string,
  ): Observable<ResendStoreAffiliationCodeResponse> {
    const safeCode = encodeURIComponent(trackingCode.trim());
    return this.http.post<ResendStoreAffiliationCodeResponse>(
      `${this.baseUrl}/public/affiliations/${safeCode}/resend-code`,
      {},
    );
  }

  /**
   * Queries public status for a store affiliation tracking code.
   *
   * @param trackingCode Affiliation tracking code (AFI-...).
   * @returns Observable emitting StoreAffiliationStatusResponse.
   */
  public getPublicAffiliationStatus(
    trackingCode: string,
  ): Observable<StoreAffiliationStatusResponse> {
    const safeCode = encodeURIComponent(trackingCode.trim());
    return this.http.get<StoreAffiliationStatusResponse>(
      `${this.baseUrl}/public/affiliations/${safeCode}`,
    );
  }

  /**
   * Queries public status for an account recovery or closure request code.
   *
   * @param trackingCode Account request tracking code (SOL-...).
   * @returns Observable emitting non-enumerating PublicAccountRequestStatus.
   */
  public getPublicAccountRequestStatus(
    trackingCode: string,
  ): Observable<PublicAccountRequestStatus> {
    const safeCode = encodeURIComponent(trackingCode.trim());
    return this.http.get<PublicAccountRequestStatus>(
      `${this.baseUrl}/public/account-requests/${safeCode}`,
    );
  }

  /**
   * Lists all store affiliation requests for System Admin review.
   *
   * @returns Observable emitting StoreAffiliationStatusResponse array.
   */
  public listAdminAffiliations(): Observable<StoreAffiliationStatusResponse[]> {
    return this.http.get<StoreAffiliationStatusResponse[]>(
      `${this.baseUrl}/admin/stores/affiliations`,
    );
  }

  /**
   * Approves a verified store affiliation, creating its store and admin credentials.
   *
   * @param affiliationId Affiliation request UUID.
   * @returns Observable emitting created store and one-time temporary password.
   */
  public approveAdminAffiliation(
    affiliationId: string,
  ): Observable<ApproveStoreAffiliationResponse> {
    const safeId = encodeURIComponent(affiliationId);
    return this.http.post<ApproveStoreAffiliationResponse>(
      `${this.baseUrl}/admin/stores/affiliations/${safeId}/approve`,
      {},
    );
  }

  /**
   * Rejects a store affiliation request with a mandatory reason.
   *
   * @param affiliationId Affiliation request UUID.
   * @param payload Rejection reason.
   * @returns Observable emitting updated StoreAffiliationStatusResponse.
   */
  public rejectAdminAffiliation(
    affiliationId: string,
    payload: RejectStoreAffiliationRequest,
  ): Observable<StoreAffiliationStatusResponse> {
    const safeId = encodeURIComponent(affiliationId);
    return this.http.post<StoreAffiliationStatusResponse>(
      `${this.baseUrl}/admin/stores/affiliations/${safeId}/reject`,
      payload,
    );
  }

  /**
   * Lists password recovery and account deactivation requests for System Admin.
   *
   * @returns Observable emitting AdminAccountRequestItem array.
   */
  public listAdminAccountRequests(): Observable<AdminAccountRequestItem[]> {
    return this.http.get<AdminAccountRequestItem[]>(`${this.baseUrl}/admin/users/requests`);
  }

  /**
   * Resolves a pending account request as ATENDIDA or RECHAZADA.
   *
   * @param requestId Account request UUID.
   * @param payload Target resolution status and note.
   * @returns Observable emitting updated AdminAccountRequestItem.
   */
  public resolveAdminAccountRequest(
    requestId: string,
    payload: ResolveAccountRequestPayload,
  ): Observable<AdminAccountRequestItem> {
    const safeId = encodeURIComponent(requestId);
    return this.http.post<AdminAccountRequestItem>(
      `${this.baseUrl}/admin/users/requests/${safeId}/resolve`,
      payload,
    );
  }

  /**
   * Fetches the authenticated user's profile, data rights notice, and closure eligibility.
   *
   * @returns Observable emitting AccountProfileResponse.
   */
  public getMyProfile(): Observable<AccountProfileResponse> {
    return this.http.get<AccountProfileResponse>(`${this.baseUrl}/account/me`);
  }

  /**
   * Updates editable contact fields on the authenticated user's profile.
   *
   * @param payload Updated fullName, phone, and address.
   * @returns Observable emitting updated AccountProfileResponse.
   */
  public updateMyProfile(
    payload: UpdateAccountProfileRequest,
  ): Observable<AccountProfileResponse> {
    return this.http.put<AccountProfileResponse>(`${this.baseUrl}/account/me`, payload);
  }

  /**
   * Submits a debt-checked account deactivation request for the authenticated user.
   *
   * @param payload Deactivation justification reason.
   * @returns Observable emitting tracking code and SLA details.
   */
  public requestAccountDeactivation(
    payload: DeactivationRequestPayload,
  ): Observable<DeactivationRequestResponse> {
    return this.http.post<DeactivationRequestResponse>(
      `${this.baseUrl}/account/me/deactivation-request`,
      payload,
    );
  }
}
