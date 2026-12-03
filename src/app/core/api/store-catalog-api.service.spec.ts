/**
 * Unit test suite for StoreCatalogApiService.
 * Verifies product CRUD, image uploads, offline read-through filtering, and stock image offline fallback.
 */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import {
  ProductItem,
  SaveProductRequest,
  StockImageSuggestion,
  UserProfile,
} from '../models/domain.models';
import { OfflineConnectivityService } from '../offline/offline-connectivity.service';
import { StoreCatalogApiService } from './store-catalog-api.service';

describe('StoreCatalogApiService', () => {
  let service: StoreCatalogApiService;
  let httpMock: HttpTestingController;
  let connectivity: OfflineConnectivityService;
  let refreshSpy: jasmine.Spy;
  let userSignal = signal<UserProfile | null>(null);

  const sampleProducts: ProductItem[] = [
    {
      id: 'prod-1',
      storeId: 'store-3',
      code: 'ABA-001',
      description: 'Azúcar rubia 1 kg',
      brand: 'Cartavio',
      provider: 'Distribuidora Sur',
      category: 'Abarrotes',
      unitOfMeasure: 'Bolsa',
      imageUrl: '/assets/products/azucar-rubia.jpg',
      cashPrice: 4.2,
      creditPrice: 4.5,
      allowsSinglePayment: true,
      allowsInstallments: false,
      status: 'ACTIVO',
    },
    {
      id: 'prod-2',
      storeId: 'store-3',
      code: 'BEB-010',
      description: 'Gaseosa 3 L',
      brand: 'Inca Kola',
      provider: null,
      category: 'Bebidas',
      unitOfMeasure: 'Botella',
      imageUrl: '/assets/products/gaseosa-3l.jpg',
      cashPrice: 9.0,
      creditPrice: 10.0,
      allowsSinglePayment: true,
      allowsInstallments: true,
      status: 'BAJA',
    },
  ];

  beforeEach(() => {
    localStorage.clear();
    userSignal = signal<UserProfile | null>({
      id: 'u-store',
      role: 'ADMIN_NEGOCIO',
      storeId: 'store-3',
      storeName: 'Bodega Don Jose',
      clientId: null,
      clientCode: null,
      email: 'tienda@credi.pe',
      fullName: 'Don Jose',
    });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { user: userSignal.asReadonly() } },
      ],
    });

    service = TestBed.inject(StoreCatalogApiService);
    httpMock = TestBed.inject(HttpTestingController);
    connectivity = TestBed.inject(OfflineConnectivityService);
    refreshSpy = spyOn(connectivity, 'refreshFromNavigator').and.returnValue(true);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  describe('GoodPathTests', () => {
    it('should list products, search stock images online, and execute CRUD plus image upload', () => {
      // Arrange
      const savePayload: SaveProductRequest = {
        code: 'ABA-014',
        description: 'Fideos tallarin 500 g',
        brand: 'Don Vittorio',
        provider: null,
        category: 'Abarrotes',
        unitOfMeasure: 'Paquete',
        cashPrice: 3.2,
        creditPrice: 3.5,
        allowsSinglePayment: true,
        allowsInstallments: false,
        imageUrl: '/assets/products/fideos-tallarin.jpg',
      };
      const file = new File(['jpg-bytes'], 'fideos.jpg', { type: 'image/jpeg' });
      let stockMatches: StockImageSuggestion[] = [];
      let uploadedProduct: ProductItem | undefined;

      // Act
      service.listProducts({ q: 'azucar', category: 'Abarrotes', includeInactive: true }).subscribe();
      const listReq = httpMock.expectOne(
        (req) =>
          req.url === `${environment.apiUrl}/store/products` &&
          req.params.get('q') === 'azucar' &&
          req.params.get('category') === 'Abarrotes' &&
          req.params.get('includeInactive') === 'true',
      );
      listReq.flush([sampleProducts[0]]);

      service.searchStockImages('azucar rubia', 4).subscribe((res) => {
        stockMatches = res;
      });
      const stockReq = httpMock.expectOne(
        (req) =>
          req.url === `${environment.apiUrl}/store/products/stock-images` &&
          req.params.get('q') === 'azucar rubia' &&
          req.params.get('limit') === '4',
      );
      stockReq.flush([
        {
          id: 'azucar-rubia',
          label: 'Azucar rubia 1 kg',
          category: 'Abarrotes',
          imageUrl: '/assets/products/azucar-rubia.jpg',
          source: 'https://world.openfoodfacts.org',
        },
      ]);

      service.createProduct(savePayload).subscribe();
      httpMock.expectOne(`${environment.apiUrl}/store/products`).flush(sampleProducts[0]);

      service.updateProduct('prod-1', savePayload).subscribe();
      const putReq = httpMock.expectOne(`${environment.apiUrl}/store/products/prod-1`);
      expect(putReq.request.method).toBe('PUT');
      putReq.flush(sampleProducts[0]);

      service.updateProductStatus('prod-1', 'BAJA').subscribe();
      const patchReq = httpMock.expectOne(`${environment.apiUrl}/store/products/prod-1/status`);
      expect(patchReq.request.body).toEqual({ status: 'BAJA' });
      patchReq.flush({ ...sampleProducts[0], status: 'BAJA' });

      service.uploadProductImage('prod-1', file).subscribe((res) => {
        uploadedProduct = res;
      });
      const uploadReq = httpMock.expectOne(`${environment.apiUrl}/store/products/prod-1/image`);
      expect(uploadReq.request.body instanceof FormData).toBeTrue();
      uploadReq.flush(sampleProducts[0]);

      // Assert
      expect(stockMatches.length).toBe(1);
      expect(stockMatches[0].imageUrl).toBe('/assets/products/azucar-rubia.jpg');
      expect(uploadedProduct?.id).toBe('prod-1');
    });
  });

  describe('BadPathTests', () => {
    it('should fallback to offline stock catalog when searchStockImages encounters HTTP status 0 or error', () => {
      // Arrange
      let offlineStatusZero: StockImageSuggestion[] = [];
      let serverErrorFallback: StockImageSuggestion[] = [];

      // Act
      service.searchStockImages('azucar rubia', 5).subscribe((res) => {
        offlineStatusZero = res;
      });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/products/stock-images`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      service.searchStockImages('pan frances', 5).subscribe((res) => {
        serverErrorFallback = res;
      });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/products/stock-images`)
        .flush({ message: 'Internal error' }, { status: 500, statusText: 'Error' });

      // Assert
      expect(connectivity.isOnline()).toBeFalse();
      expect(offlineStatusZero.length).toBeGreaterThan(0);
      expect(offlineStatusZero[0].imageUrl).toBe('/assets/products/azucar-rubia.jpg');
      expect(serverErrorFallback[0].imageUrl).toBe('/assets/products/pan-frances.jpg');
    });

    it('should filter master catalog cache on HTTP status 0 and rethrow uncached or 500 errors', () => {
      // Arrange
      service.listProducts({ includeInactive: true }).subscribe();
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/products`)
        .flush(sampleProducts);

      let filteredFallback: ProductItem[] = [];
      let serverStatus = 0;

      // Act
      service
        .listProducts({ q: 'azucar', category: 'Abarrotes', includeInactive: false })
        .subscribe((res) => {
          filteredFallback = res;
        });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/products`)
        .error(new ProgressEvent('error'), { status: 0, statusText: 'Offline' });

      service.listProducts({ q: 'azucar', includeInactive: false }).subscribe({
        error: (err) => {
          serverStatus = err.status;
        },
      });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/products`)
        .flush({ message: 'Server error' }, { status: 500, statusText: 'Server Error' });

      // Assert
      expect(filteredFallback.length).toBe(1);
      expect(filteredFallback[0].code).toBe('ABA-001');
      expect(serverStatus).toBe(500);
    });
  });

  describe('NeutralPathTests', () => {
    it('should use offline stock catalog and cached products directly when navigator is offline', () => {
      // Arrange
      service.listProducts({ includeInactive: true }).subscribe();
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/products`)
        .flush(sampleProducts);

      refreshSpy.and.returnValue(false);
      let offlineProducts: ProductItem[] = [];
      let offlineStock: StockImageSuggestion[] = [];

      // Act
      service.listProducts({ category: 'Todos', includeInactive: false }).subscribe((res) => {
        offlineProducts = res;
      });
      service.searchStockImages('leche', 3).subscribe((res) => {
        offlineStock = res;
      });

      // Assert
      httpMock.expectNone(`${environment.apiUrl}/store/products`);
      httpMock.expectNone(`${environment.apiUrl}/store/products/stock-images`);
      expect(offlineProducts.length).toBe(1);
      expect(offlineProducts[0].status).toBe('ACTIVO');
      expect(offlineStock.length).toBeGreaterThan(0);
      expect(offlineStock[0].imageUrl).toContain('/assets/products/');
    });

    it('should fallback to offline stock suggestions when backend returns an empty list', () => {
      // Arrange
      let results: StockImageSuggestion[] = [];

      // Act
      service.searchStockImages('arroz', 3).subscribe((res) => {
        results = res;
      });
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/products/stock-images`)
        .flush([]);

      // Assert
      expect(results.length).toBeGreaterThan(0);
      expect(results.some((item) => item.id === 'arroz-superior')).toBeTrue();
    });

    it('should preserve AGOTADO products when includeInactive is false offline and support AGOTADO status patch', () => {
      // Arrange
      const withAgotado: ProductItem[] = [
        ...sampleProducts,
        {
          ...sampleProducts[0],
          id: 'prod-3',
          code: 'BEB-003',
          description: 'Gaseosa Inca Kola 1.5L',
          category: 'Bebidas',
          status: 'AGOTADO',
        },
      ];
      service.listProducts({ includeInactive: true }).subscribe();
      httpMock
        .expectOne((req) => req.url === `${environment.apiUrl}/store/products`)
        .flush(withAgotado);

      refreshSpy.and.returnValue(false);
      let posProducts: ProductItem[] = [];

      // Act
      service.listProducts({ includeInactive: false }).subscribe((res) => {
        posProducts = res;
      });

      refreshSpy.and.returnValue(true);
      service.updateProductStatus('prod-1', 'AGOTADO').subscribe();
      const patchReq = httpMock.expectOne(`${environment.apiUrl}/store/products/prod-1/status`);
      expect(patchReq.request.body).toEqual({ status: 'AGOTADO' });
      patchReq.flush({ ...sampleProducts[0], status: 'AGOTADO' });

      // Assert
      expect(posProducts.map((p) => p.status)).toEqual(['ACTIVO', 'AGOTADO']);
    });
  });
});
