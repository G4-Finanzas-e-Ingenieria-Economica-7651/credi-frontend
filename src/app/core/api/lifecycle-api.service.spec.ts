/**
 * Unit test suite for LifecycleApiService.
 * Verifies every public onboarding, admin review, and authenticated self-service endpoint URL, HTTP verb, and payload.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import {
  AccountProfileResponse,
  AdminAccountRequestItem,
  ApproveStoreAffiliationResponse,
  CreateStoreAffiliationRequest,
  CreateStoreAffiliationResponse,
  DeactivationRequestResponse,
  PublicAccountRequestStatus,
  StoreAffiliationStatusResponse,
  UpdateAccountProfileRequest,
} from '../models/lifecycle.models';
import { LifecycleApiService } from './lifecycle-api.service';

describe('LifecycleApiService', () => {
  let service: LifecycleApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(LifecycleApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('GoodPathTests', () => {
    it('should call public store affiliation and public tracking endpoints with expected URLs, verbs, and bodies', () => {
      // Arrange
      const createPayload: CreateStoreAffiliationRequest = {
        ruc: '20601234567',
        legalName: 'Inversiones El Sol S.A.C.',
        commercialName: 'Bodega El Sol',
        category: 'Bodega',
        address: 'Av. Los Alamos 245, SJL',
        phone: '+51 987 654 321',
        ownerFullName: 'Rosa Quispe',
        ownerDni: '41234567',
        ownerEmail: 'rosa@elsol.pe',
      };
      const createRes: CreateStoreAffiliationResponse = {
        trackingCode: 'AFI-2026-0001',
        status: 'PENDIENTE_VERIFICACION',
        demoVerificationCode: '482910',
        message: 'Solicitud registrada.',
        slaHours: 24,
        createdAt: '2026-11-28T10:00:00Z',
      };
      const affiliationStatus: StoreAffiliationStatusResponse = {
        id: 'aff-1',
        trackingCode: 'AFI-2026-0001',
        commercialName: 'Bodega El Sol',
        legalName: 'Inversiones El Sol S.A.C.',
        ruc: '20601234567',
        ownerFullName: 'Rosa Quispe',
        ownerEmail: 'rosa@elsol.pe',
        status: 'PENDIENTE_REVISION',
        verified: true,
        resolutionNote: null,
        slaHours: 24,
        createdAt: '2026-11-28T10:00:00Z',
        resolvedAt: null,
      };
      const accountReqStatus: PublicAccountRequestStatus = {
        trackingCode: 'SOL-2026-0007',
        type: 'RECUPERACION_CLAVE',
        status: 'PENDIENTE',
        supportChannel: 'Mesa de ayuda Credi',
        slaHours: 12,
        resolutionNote: null,
        createdAt: '2026-11-28T10:15:00Z',
        resolvedAt: null,
      };

      let submitMethod = '';
      let submitBody: CreateStoreAffiliationRequest | undefined = undefined;
      let submitResult: CreateStoreAffiliationResponse | undefined;

      let verifyMethod = '';
      let verifyBody: { code: string } | undefined = undefined;
      let verifyResult: StoreAffiliationStatusResponse | undefined;

      let afiGetMethod = '';
      let afiGetResult: StoreAffiliationStatusResponse | undefined;

      let solGetMethod = '';
      let solGetResult: PublicAccountRequestStatus | undefined;

      // Act
      service.submitStoreAffiliation(createPayload).subscribe((res) => {
        submitResult = res;
      });
      const submitReq = httpMock.expectOne(`${environment.apiUrl}/public/affiliations`);
      submitMethod = submitReq.request.method;
      submitBody = submitReq.request.body as CreateStoreAffiliationRequest;
      submitReq.flush(createRes);

      service.verifyStoreAffiliation('AFI-2026-0001', { code: '482910' }).subscribe((res) => {
        verifyResult = res;
      });
      const verifyReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026-0001/verify`,
      );
      verifyMethod = verifyReq.request.method;
      verifyBody = verifyReq.request.body as { code: string };
      verifyReq.flush(affiliationStatus);

      service.getPublicAffiliationStatus('AFI-2026-0001').subscribe((res) => {
        afiGetResult = res;
      });
      const afiGetReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026-0001`,
      );
      afiGetMethod = afiGetReq.request.method;
      afiGetReq.flush(affiliationStatus);

      service.getPublicAccountRequestStatus('SOL-2026-0007').subscribe((res) => {
        solGetResult = res;
      });
      const solGetReq = httpMock.expectOne(
        `${environment.apiUrl}/public/account-requests/SOL-2026-0007`,
      );
      solGetMethod = solGetReq.request.method;
      solGetReq.flush(accountReqStatus);

      let resendUrl = '';
      let resendCodeValue = '';
      service.resendStoreAffiliationCode(' AFI-2026-0001 ').subscribe((res) => {
        resendCodeValue = res.demoVerificationCode ?? '';
      });
      const resendReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026-0001/resend-code`,
      );
      resendUrl = resendReq.request.url;
      expect(resendReq.request.method).toBe('POST');
      resendReq.flush({ ...affiliationStatus, status: 'PENDIENTE_VERIFICACION', demoVerificationCode: '918273' });

      // Assert
      expect(submitMethod).toBe('POST');
      expect(submitBody).toEqual(createPayload);
      expect(submitResult).toEqual(createRes);

      expect(verifyMethod).toBe('POST');
      expect(verifyBody).toEqual({ code: '482910' });
      expect(verifyResult).toEqual(affiliationStatus);

      expect(afiGetMethod).toBe('GET');
      expect(afiGetResult).toEqual(affiliationStatus);

      expect(solGetMethod).toBe('GET');
      expect(solGetResult).toEqual(accountReqStatus);
      expect(resendUrl).toBe(`${environment.apiUrl}/public/affiliations/AFI-2026-0001/resend-code`);
      expect(resendCodeValue).toBe('918273');
    });

    it('should call admin affiliation and account-request endpoints with expected URLs, verbs, and bodies', () => {
      // Arrange
      const listAffiliationsRes: StoreAffiliationStatusResponse[] = [
        {
          id: 'aff-2',
          trackingCode: 'AFI-2026-0002',
          commercialName: 'Panaderia Santa Rosa',
          legalName: 'Santa Rosa E.I.R.L.',
          ruc: '20555666777',
          ownerFullName: 'Luis Torres',
          ownerEmail: 'luis@santarosa.pe',
          status: 'PENDIENTE_REVISION',
          verified: true,
          resolutionNote: null,
          slaHours: 24,
          createdAt: '2026-11-28T09:00:00Z',
          resolvedAt: null,
        },
      ];
      const approveRes: ApproveStoreAffiliationResponse = {
        affiliationId: 'aff-2',
        trackingCode: 'AFI-2026-0002',
        storeId: 'store-9',
        storeName: 'Panaderia Santa Rosa',
        adminEmail: 'luis@santarosa.pe',
        temporaryPassword: 'Temp#2026',
        status: 'APROBADA',
      };
      const rejectedRes: StoreAffiliationStatusResponse = {
        ...listAffiliationsRes[0],
        status: 'RECHAZADA',
        resolutionNote: 'RUC observado',
      };
      const accountRequestsRes: AdminAccountRequestItem[] = [
        {
          id: 'req-10',
          trackingCode: 'SOL-2026-0010',
          type: 'BAJA_CUENTA',
          identifier: 'carlos.ramos',
          userId: 'usr-2',
          storeId: 'store-3',
          reason: 'Cierre voluntario',
          pendingObligationsAmount: 0,
          status: 'PENDIENTE',
          supportChannel: 'Atencion Credi',
          slaHours: 24,
          resolutionNote: null,
          createdAt: '2026-11-28T08:00:00Z',
          resolvedAt: null,
        },
      ];
      const resolvedItem: AdminAccountRequestItem = {
        ...accountRequestsRes[0],
        status: 'ATENDIDA',
        resolutionNote: 'Baja ejecutada',
      };

      let listAfiMethod = '';
      let listAfiResult: StoreAffiliationStatusResponse[] | undefined;

      let approveMethod = '';
      let approveBody: Record<string, never> | undefined = undefined;
      let approveResult: ApproveStoreAffiliationResponse | undefined;

      let rejectMethod = '';
      let rejectBody: { reason: string } | undefined = undefined;
      let rejectResult: StoreAffiliationStatusResponse | undefined;

      let listReqMethod = '';
      let listReqResult: AdminAccountRequestItem[] | undefined;

      let resolveMethod = '';
      let resolveBody: { status: 'ATENDIDA' | 'RECHAZADA'; resolutionNote: string } | undefined =
        undefined;
      let resolveResult: AdminAccountRequestItem | undefined;

      // Act
      service.listAdminAffiliations().subscribe((res) => {
        listAfiResult = res;
      });
      const listAfiReq = httpMock.expectOne(`${environment.apiUrl}/admin/stores/affiliations`);
      listAfiMethod = listAfiReq.request.method;
      listAfiReq.flush(listAffiliationsRes);

      service.approveAdminAffiliation('aff-2').subscribe((res) => {
        approveResult = res;
      });
      const approveReq = httpMock.expectOne(
        `${environment.apiUrl}/admin/stores/affiliations/aff-2/approve`,
      );
      approveMethod = approveReq.request.method;
      approveBody = approveReq.request.body as Record<string, never>;
      approveReq.flush(approveRes);

      service.rejectAdminAffiliation('aff-2', { reason: 'RUC observado' }).subscribe((res) => {
        rejectResult = res;
      });
      const rejectReq = httpMock.expectOne(
        `${environment.apiUrl}/admin/stores/affiliations/aff-2/reject`,
      );
      rejectMethod = rejectReq.request.method;
      rejectBody = rejectReq.request.body as { reason: string };
      rejectReq.flush(rejectedRes);

      service.listAdminAccountRequests().subscribe((res) => {
        listReqResult = res;
      });
      const listReq = httpMock.expectOne(`${environment.apiUrl}/admin/users/requests`);
      listReqMethod = listReq.request.method;
      listReq.flush(accountRequestsRes);

      service
        .resolveAdminAccountRequest('req-10', {
          status: 'ATENDIDA',
          resolutionNote: 'Baja ejecutada',
        })
        .subscribe((res) => {
          resolveResult = res;
        });
      const resolveReq = httpMock.expectOne(
        `${environment.apiUrl}/admin/users/requests/req-10/resolve`,
      );
      resolveMethod = resolveReq.request.method;
      resolveBody = resolveReq.request.body as {
        status: 'ATENDIDA' | 'RECHAZADA';
        resolutionNote: string;
      };
      resolveReq.flush(resolvedItem);

      // Assert
      expect(listAfiMethod).toBe('GET');
      expect(listAfiResult).toEqual(listAffiliationsRes);

      expect(approveMethod).toBe('POST');
      expect(approveBody).toEqual({});
      expect(approveResult).toEqual(approveRes);

      expect(rejectMethod).toBe('POST');
      expect(rejectBody).toEqual({ reason: 'RUC observado' });
      expect(rejectResult).toEqual(rejectedRes);

      expect(listReqMethod).toBe('GET');
      expect(listReqResult).toEqual(accountRequestsRes);

      expect(resolveMethod).toBe('POST');
      expect(resolveBody).toEqual({ status: 'ATENDIDA', resolutionNote: 'Baja ejecutada' });
      expect(resolveResult).toEqual(resolvedItem);
    });

    it('should call authenticated self-service /api/account/me endpoints with expected URLs, verbs, and bodies', () => {
      // Arrange
      const profileRes: AccountProfileResponse = {
        userId: 'usr-1',
        role: 'CLIENTE',
        identifier: 'carlos.ramos',
        fullName: 'Carlos Ramos',
        email: 'carlos@credi.pe',
        phone: '987654321',
        address: 'Jr. Union 101',
        storeName: 'Bodega Don Jose',
        documentNumber: '44556677',
        pendingObligationsAmount: 0,
        currency: 'PEN',
        canRequestClosure: true,
        blockingReason: null,
        activeClosureTrackingCode: null,
        dataRetentionNotice: 'Ley N. 29733: datos protegidos.',
      };
      const updatePayload: UpdateAccountProfileRequest = {
        fullName: 'Carlos A. Ramos',
        phone: '999888777',
        address: 'Av. Peru 200',
      };
      const updatedRes: AccountProfileResponse = {
        ...profileRes,
        ...updatePayload,
      };
      const deactivationRes: DeactivationRequestResponse = {
        trackingCode: 'SOL-2026-0099',
        status: 'PENDIENTE',
        slaHours: 48,
        message: 'Solicitud de baja registrada.',
      };

      let getMethod = '';
      let getResult: AccountProfileResponse | undefined;

      let putMethod = '';
      let putBody: UpdateAccountProfileRequest | undefined = undefined;
      let putResult: AccountProfileResponse | undefined;

      let postMethod = '';
      let postBody: { reason: string } | undefined = undefined;
      let postResult: DeactivationRequestResponse | undefined;

      // Act
      service.getMyProfile().subscribe((res) => {
        getResult = res;
      });
      const getReq = httpMock.expectOne(`${environment.apiUrl}/account/me`);
      getMethod = getReq.request.method;
      getReq.flush(profileRes);

      service.updateMyProfile(updatePayload).subscribe((res) => {
        putResult = res;
      });
      const putReq = httpMock.expectOne(`${environment.apiUrl}/account/me`);
      putMethod = putReq.request.method;
      putBody = putReq.request.body as UpdateAccountProfileRequest;
      putReq.flush(updatedRes);

      service.requestAccountDeactivation({ reason: 'Sin uso reciente' }).subscribe((res) => {
        postResult = res;
      });
      const postReq = httpMock.expectOne(`${environment.apiUrl}/account/me/deactivation-request`);
      postMethod = postReq.request.method;
      postBody = postReq.request.body as { reason: string };
      postReq.flush(deactivationRes);

      // Assert
      expect(getMethod).toBe('GET');
      expect(getResult).toEqual(profileRes);

      expect(putMethod).toBe('PUT');
      expect(putBody).toEqual(updatePayload);
      expect(putResult).toEqual(updatedRes);

      expect(postMethod).toBe('POST');
      expect(postBody).toEqual({ reason: 'Sin uso reciente' });
      expect(postResult).toEqual(deactivationRes);
    });
  });

  describe('BadPathTests', () => {
    it('should propagate HTTP errors on affiliation submission, public lookup, and deactivation requests', () => {
      // Arrange
      let submitStatus = 0;
      let lookupStatus = 0;
      let deactivationStatus = 0;

      // Act
      service
        .submitStoreAffiliation({
          ruc: '20601234567',
          legalName: 'Dup S.A.C.',
          commercialName: 'Dup',
          category: 'Bodega',
          address: 'Lima',
          phone: '987654321',
          ownerFullName: 'Ana',
          ownerDni: '12345678',
          ownerEmail: 'ana@dup.pe',
        })
        .subscribe({
          error: (err: { status: number }) => {
            submitStatus = err.status;
          },
        });
      httpMock
        .expectOne(`${environment.apiUrl}/public/affiliations`)
        .flush({ message: 'RUC duplicado' }, { status: 409, statusText: 'Conflict' });

      service.getPublicAccountRequestStatus('SOL-404').subscribe({
        error: (err: { status: number }) => {
          lookupStatus = err.status;
        },
      });
      httpMock
        .expectOne(`${environment.apiUrl}/public/account-requests/SOL-404`)
        .flush({ message: 'No encontrado' }, { status: 404, statusText: 'Not Found' });

      service.requestAccountDeactivation({ reason: 'Cerrar cuenta' }).subscribe({
        error: (err: { status: number }) => {
          deactivationStatus = err.status;
        },
      });
      httpMock
        .expectOne(`${environment.apiUrl}/account/me/deactivation-request`)
        .flush(
          { message: 'Tiene deuda vigente' },
          { status: 422, statusText: 'Unprocessable Entity' },
        );

      // Assert
      expect(submitStatus).toBe(409);
      expect(lookupStatus).toBe(404);
      expect(deactivationStatus).toBe(422);
    });
  });

  describe('NeutralPathTests', () => {
    it('should trim whitespace and URI-encode tracking codes and UUID path parameters', () => {
      // Arrange
      const rawTrackingCode = '  AFI-2026/01  ';
      const rawAccountCode = '  SOL-2026/02 ';
      const rawId = 'aff/id 1';
      let verifyUrl = '';
      let afiUrl = '';
      let solUrl = '';
      let approveUrl = '';
      let resolveUrl = '';

      // Act
      service.verifyStoreAffiliation(rawTrackingCode, { code: '123456' }).subscribe();
      const verifyReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026%2F01/verify`,
      );
      verifyUrl = verifyReq.request.url;
      verifyReq.flush({});

      service.getPublicAffiliationStatus(rawTrackingCode).subscribe();
      const afiReq = httpMock.expectOne(
        `${environment.apiUrl}/public/affiliations/AFI-2026%2F01`,
      );
      afiUrl = afiReq.request.url;
      afiReq.flush({});

      service.getPublicAccountRequestStatus(rawAccountCode).subscribe();
      const solReq = httpMock.expectOne(
        `${environment.apiUrl}/public/account-requests/SOL-2026%2F02`,
      );
      solUrl = solReq.request.url;
      solReq.flush({});

      service.approveAdminAffiliation(rawId).subscribe();
      const approveReq = httpMock.expectOne(
        `${environment.apiUrl}/admin/stores/affiliations/aff%2Fid%201/approve`,
      );
      approveUrl = approveReq.request.url;
      approveReq.flush({});

      service
        .resolveAdminAccountRequest(rawId, { status: 'RECHAZADA', resolutionNote: 'Incompleto' })
        .subscribe();
      const resolveReq = httpMock.expectOne(
        `${environment.apiUrl}/admin/users/requests/aff%2Fid%201/resolve`,
      );
      resolveUrl = resolveReq.request.url;
      resolveReq.flush({});

      // Assert
      expect(verifyUrl).toBe(`${environment.apiUrl}/public/affiliations/AFI-2026%2F01/verify`);
      expect(afiUrl).toBe(`${environment.apiUrl}/public/affiliations/AFI-2026%2F01`);
      expect(solUrl).toBe(`${environment.apiUrl}/public/account-requests/SOL-2026%2F02`);
      expect(approveUrl).toBe(
        `${environment.apiUrl}/admin/stores/affiliations/aff%2Fid%201/approve`,
      );
      expect(resolveUrl).toBe(
        `${environment.apiUrl}/admin/users/requests/aff%2Fid%201/resolve`,
      );
    });
  });
});
