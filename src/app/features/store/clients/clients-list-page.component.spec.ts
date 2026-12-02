/**
 * Unit test suite for ClientsListPageComponent: due-today chip per client card.
 */
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { StoreClientsApiService } from '../../../core/api/store-clients-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { ClientSummary, UserProfile } from '../../../core/models/domain.models';
import { ClientsListPageComponent } from './clients-list-page.component';

describe('ClientsListPageComponent', () => {
  let fixture: ComponentFixture<ClientsListPageComponent>;
  let clientsApiSpy: jasmine.SpyObj<StoreClientsApiService>;

  const storeUser: UserProfile = {
    id: 'u-store',
    role: 'ADMIN_NEGOCIO',
    storeId: 'store-3',
    storeName: 'Bodega Don Jose',
    clientId: null,
    clientCode: null,
    email: 'tienda@credi.pe',
    fullName: 'Tienda',
  };

  const baseClient: ClientSummary = {
    id: 'c-1',
    clientCode: 'CLI-001',
    documentType: 'DNI',
    documentNumber: '72819043',
    firstName: 'Maria',
    lastName: 'Mendoza',
    fullName: 'Maria Mendoza',
    phone: '999999999',
    address: null,
    username: 'maria',
    status: 'ACTIVO',
    healthStatus: 'CON_ATRASO',
    currency: 'PEN',
    creditLimit: 500,
    currentDebt: 300,
    availableCredit: 200,
    overdueDays: 4,
    cutoffDay: 25,
    paymentDay: 5,
    maxInstallments: 6,
    compAnnualEffectiveRateDecimal: 0.185,
    totalDueToday: 143.19,
  };

  beforeEach(async () => {
    clientsApiSpy = jasmine.createSpyObj<StoreClientsApiService>('StoreClientsApiService', [
      'listClients',
    ]);
    clientsApiSpy.listClients.and.returnValue(
      of([baseClient, { ...baseClient, id: 'c-2', clientCode: 'CLI-002', totalDueToday: 0 }]),
    );

    await TestBed.configureTestingModule({
      imports: [ClientsListPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: StoreClientsApiService, useValue: clientsApiSpy },
        {
          provide: AuthService,
          useValue: {
            user: signal<UserProfile | null>(storeUser).asReadonly(),
            role: signal<'ADMIN_NEGOCIO' | null>('ADMIN_NEGOCIO').asReadonly(),
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  it('should show the due-today chip with the amount, and S/ 0.00 when nothing is due', () => {
    // Arrange
    fixture = TestBed.createComponent(ClientsListPageComponent);

    // Act
    fixture.detectChanges();
    const due = fixture.nativeElement.querySelector(
      '[data-testid="client-due-today-CLI-001"]',
    ) as HTMLElement;
    const none = fixture.nativeElement.querySelector(
      '[data-testid="client-due-today-CLI-002"]',
    ) as HTMLElement;

    // Assert
    expect(due.textContent).toContain('S/ 143.19');
    expect(none.textContent).toContain('S/ 0.00');
  });
});
