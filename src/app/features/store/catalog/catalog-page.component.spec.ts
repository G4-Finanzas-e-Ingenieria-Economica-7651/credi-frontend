/**
 * Unit test suite for CatalogPageComponent (Screen 4 Catalogo).
 * Verifies debounced and explicit stock photo search for azucar rubia, stock image selection binding, and validation.
 */
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { StoreCatalogApiService } from '../../../core/api/store-catalog-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { OperationalClockService } from '../../../core/clock/operational-clock.service';
import {
  ProductItem,
  StockImageSuggestion,
  UserProfile,
} from '../../../core/models/domain.models';
import { OfflineConnectivityService } from '../../../core/offline/offline-connectivity.service';
import { DEFAULT_PRODUCT_IMAGE_URL } from '../../../core/utils/format.util';
import { CatalogPageComponent } from './catalog-page.component';

describe('CatalogPageComponent', () => {
  let fixture: ComponentFixture<CatalogPageComponent>;
  let component: CatalogPageComponent;
  let catalogApiSpy: jasmine.SpyObj<StoreCatalogApiService>;
  let connectivity: OfflineConnectivityService;
  let fixedClockSignal: ReturnType<typeof signal<boolean>>;

  const azucarStock: StockImageSuggestion[] = [
    {
      id: 'azucar-rubia',
      label: 'Azucar rubia 1 kg',
      category: 'Abarrotes',
      imageUrl: '/assets/products/azucar-rubia.jpg',
      source: 'https://world.openfoodfacts.org/product/7751160000425',
    },
    {
      id: 'arroz-superior',
      label: 'Arroz superior 5 kg',
      category: 'Abarrotes',
      imageUrl: '/assets/products/arroz-superior.jpg',
      source: 'https://commons.wikimedia.org',
    },
  ];

  const existingProduct: ProductItem = {
    id: 'prod-1',
    storeId: 'store-3',
    code: 'ABA-001',
    description: 'Arroz superior 5 kg',
    brand: 'Costeno',
    provider: 'Molino Norte',
    category: 'Abarrotes',
    unitOfMeasure: 'Bolsa',
    imageUrl: '/assets/products/arroz-superior.jpg',
    cashPrice: 21.5,
    creditPrice: 23.0,
    allowsSinglePayment: true,
    allowsInstallments: true,
    status: 'ACTIVO',
  };

  const userProfile: UserProfile = {
    id: 'u-store',
    role: 'ADMIN_NEGOCIO',
    storeId: 'store-3',
    storeName: 'Bodega Don Jose',
    clientId: null,
    clientCode: null,
    email: 'tienda@credi.pe',
    fullName: 'Don Jose',
  };

  beforeEach(async () => {
    fixedClockSignal = signal(true);
    catalogApiSpy = jasmine.createSpyObj<StoreCatalogApiService>('StoreCatalogApiService', [
      'listProducts',
      'searchStockImages',
      'createProduct',
      'updateProduct',
      'updateProductStatus',
      'uploadProductImage',
    ]);
    catalogApiSpy.listProducts.and.returnValue(of([existingProduct]));
    catalogApiSpy.searchStockImages.and.returnValue(of(azucarStock));
    catalogApiSpy.createProduct.and.returnValue(
      of({
        ...existingProduct,
        id: 'prod-new',
        code: 'ABA-004',
        description: 'Azucar rubia 1 kg',
        imageUrl: '/assets/products/azucar-rubia.jpg',
      }),
    );
    catalogApiSpy.updateProduct.and.returnValue(of(existingProduct));
    catalogApiSpy.updateProductStatus.and.returnValue(
      of({ ...existingProduct, status: 'BAJA' }),
    );
    catalogApiSpy.uploadProductImage.and.returnValue(of(existingProduct));

    await TestBed.configureTestingModule({
      imports: [CatalogPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: StoreCatalogApiService, useValue: catalogApiSpy },
        {
          provide: OperationalClockService,
          useValue: {
            todayLabel: () => '03/12/2026 · 10:15',
            isFixedClock: fixedClockSignal.asReadonly(),
            operationalDateLabel: () => '03/12/2026',
          },
        },
        {
          provide: AuthService,
          useValue: {
            user: signal<UserProfile | null>(userProfile).asReadonly(),
            role: signal<'ADMIN_NEGOCIO' | null>('ADMIN_NEGOCIO').asReadonly(),
          },
        },
      ],
    }).compileComponents();

    connectivity = TestBed.inject(OfflineConnectivityService);
    connectivity.reportNetworkState(true);
  });

  afterEach(() => {
    fixture?.destroy();
  });

  describe('GoodPathTests', () => {
    it('should search stock photos for azucar rubia, bind imageUrl on click, and submit product cleanly', fakeAsync(() => {
      // Arrange
      fixture = TestBed.createComponent(CatalogPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const descInput = fixture.nativeElement.querySelector(
        '[data-testid="catalog-description-input"]',
      ) as HTMLInputElement;

      // Act
      descInput.value = 'azucar rubia';
      descInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      tick(260);
      fixture.detectChanges();

      const optionBtn = fixture.nativeElement.querySelector(
        '[data-testid="catalog-stock-option-0"]',
      ) as HTMLButtonElement;
      optionBtn.click();
      fixture.detectChanges();

      const previewImg = fixture.nativeElement.querySelector(
        '[data-testid="catalog-image-preview"]',
      ) as HTMLImageElement;

      component.productForm.patchValue({
        code: 'aba-004',
        brand: 'Cartavio',
        cashPrice: 4.0,
        creditPrice: 4.5,
        allowsSinglePayment: true,
        allowsInstallments: false,
      });
      component.submitProduct();
      fixture.detectChanges();

      // Assert
      expect(catalogApiSpy.searchStockImages).toHaveBeenCalledWith('azucar rubia', 6);
      expect(optionBtn).not.toBeNull();
      expect(previewImg.getAttribute('src')).toBe('/assets/products/azucar-rubia.jpg');
      expect(catalogApiSpy.createProduct).toHaveBeenCalledWith(
        jasmine.objectContaining({
          code: 'ABA-004',
          description: 'azucar rubia',
          imageUrl: '/assets/products/azucar-rubia.jpg',
        }),
      );
      expect(
        fixture.nativeElement.querySelector('[data-testid="catalog-form-success"]')?.textContent,
      ).toContain('ABA-004');
      expect(
        fixture.nativeElement.querySelector('[data-testid="catalog-fixed-clock-badge"]')?.textContent,
      ).toContain('Fecha operativa: 03/12/2026');
      expect(
        fixture.nativeElement.querySelector('[data-testid="catalog-online-badge"]')?.textContent,
      ).toContain('En linea');
    }));

    it('should support explicit stock search button, product edit, and status toggle', () => {
      // Arrange
      fixture = TestBed.createComponent(CatalogPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      const editBtn = fixture.nativeElement.querySelector(
        '[data-testid="catalog-edit-btn-ABA-001"]',
      ) as HTMLButtonElement;
      const toggleBtn = fixture.nativeElement.querySelector(
        '[data-testid="catalog-toggle-status-btn-ABA-001"]',
      ) as HTMLButtonElement;
      const stockBtn = fixture.nativeElement.querySelector(
        '[data-testid="catalog-stock-search-btn"]',
      ) as HTMLButtonElement;

      // Act
      editBtn.click();
      fixture.detectChanges();
      stockBtn.click();
      fixture.detectChanges();
      component.submitProduct();
      toggleBtn.click();
      fixture.detectChanges();

      // Assert
      expect(catalogApiSpy.searchStockImages).toHaveBeenCalledWith('Arroz superior 5 kg', 6);
      expect(catalogApiSpy.updateProduct).toHaveBeenCalledWith('prod-1', jasmine.any(Object));
      expect(catalogApiSpy.updateProductStatus).toHaveBeenCalledWith('prod-1', 'BAJA');
    });

    it('should upload valid PNG image file on product submission and clear filters cleanly', () => {
      // Arrange
      fixture = TestBed.createComponent(CatalogPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const validPng = new File(['png-bytes'], 'azucar.png', { type: 'image/png' });
      const fileEvent = { target: { files: [validPng], value: 'azucar.png' } } as unknown as Event;

      // Act
      component.onFileSelected(fileEvent);
      component.productForm.patchValue({
        code: 'ABA-020',
        description: 'Azucar blanca',
        brand: 'Paramonga',
        cashPrice: 4.0,
        creditPrice: 4.5,
      });
      component.submitProduct();
      component.searchTerm.set('inexistente');
      component.clearFilters();

      // Assert
      expect(catalogApiSpy.createProduct).toHaveBeenCalled();
      expect(catalogApiSpy.uploadProductImage).toHaveBeenCalledWith('prod-new', validPng);
      expect(component.searchTerm()).toBe('');
      expect(component.selectedCategory()).toBe('Todos');
    });
  });

  describe('BadPathTests', () => {
    it('should enforce credit >= cash, required modality, and valid JPG/PNG file size', () => {
      // Arrange
      fixture = TestBed.createComponent(CatalogPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const badFile = new File(['gif'], 'anim.gif', { type: 'image/gif' });
      const badEvent = { target: { files: [badFile], value: 'anim.gif' } } as unknown as Event;
      const hugeFile = new File([new Uint8Array(2 * 1024 * 1024 + 10)], 'huge.png', { type: 'image/png' });
      const hugeEvent = { target: { files: [hugeFile], value: 'huge.png' } } as unknown as Event;

      // Act
      component.submitProduct();
      const invalidFormErr = component.formError();

      component.productForm.patchValue({
        code: 'A!',
        description: '   ',
        brand: '   ',
        cashPrice: 12,
        creditPrice: 15,
      });
      component.submitProduct();
      fixture.detectChanges();
      const codeInvalidErr = component.formError();
      const descInvalid = component.productForm.controls.description.invalid;
      const brandInvalid = component.productForm.controls.brand.invalid;

      component.productForm.patchValue({
        code: 'ABA-009',
        description: 'Aceite',
        brand: 'Primor',
        cashPrice: 12,
        creditPrice: 10,
      });
      component.submitProduct();
      const priceErr = component.formError();

      component.productForm.patchValue({
        creditPrice: 13,
        allowsSinglePayment: false,
        allowsInstallments: false,
      });
      component.submitProduct();
      const modalityErr = component.formError();

      component.onFileSelected(badEvent);
      const mimeErr = component.formError();

      component.onFileSelected(hugeEvent);
      const sizeErr = component.formError();

      // Assert
      expect(invalidFormErr).toContain('Completa todos los campos');
      expect(codeInvalidErr).toContain('2 y 30 caracteres');
      expect(descInvalid).toBeTrue();
      expect(brandInvalid).toBeTrue();
      expect(priceErr).toContain('mayor o igual al precio al contado');
      expect(modalityErr).toContain('al menos una modalidad');
      expect(mimeErr).toContain('JPG o PNG');
      expect(sizeErr).toContain('2 MB');
      expect(catalogApiSpy.createProduct).not.toHaveBeenCalled();
    });

    it('should render error UI state when initial product list fails to load', () => {
      // Arrange
      catalogApiSpy.listProducts.and.returnValue(
        throwError(() => new Error('Backend down')),
      );
      fixture = TestBed.createComponent(CatalogPageComponent);
      component = fixture.componentInstance;

      // Act
      fixture.detectChanges();

      // Assert
      expect(component.listState()).toBe('error');
      expect(
        fixture.nativeElement.querySelector('[data-testid="catalog-list-error"]'),
      ).not.toBeNull();
    });
  });

  describe('NeutralPathTests', () => {
    it('should reset form on cancelEdit, fallback broken images once, and format modality labels', () => {
      // Arrange
      fixture = TestBed.createComponent(CatalogPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
      const img = document.createElement('img');

      // Act
      component.editProduct(existingProduct);
      component.cancelEdit();
      component.onProductImageError({ target: img } as unknown as Event);
      const cuotasLabel = component.modalityLabel({
        ...existingProduct,
        allowsSinglePayment: false,
        allowsInstallments: true,
      });
      const singleLabel = component.modalityLabel({
        ...existingProduct,
        allowsSinglePayment: true,
        allowsInstallments: false,
      });

      // Assert
      expect(component.editingProductId()).toBeNull();
      expect(component.selectedStockImageUrl()).toBeNull();
      expect(img.getAttribute('src')).toBe(DEFAULT_PRODUCT_IMAGE_URL);
      expect(cuotasLabel).toBe('Solo en cuotas');
      expect(singleLabel).toBe('Solo fin de mes');
    });

    it('should omit duplicate Litros from UNITS and normalize Litros -> Litro when editing (B-09)', () => {
      // Arrange
      fixture = TestBed.createComponent(CatalogPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Act
      component.editProduct({ ...existingProduct, unitOfMeasure: 'Litros' });
      fixture.detectChanges();

      // Assert
      expect(component.units).not.toContain('Litros');
      expect(component.units).toContain('Litro');
      expect(component.productForm.controls.unitOfMeasure.value).toBe('Litro');
    });

    it('should filter by status chips (Activos default, Agotados, Dados de baja, Todos) with counts and AGOTADO transitions', () => {
      // Arrange
      const agotadoProd: ProductItem = {
        ...existingProduct,
        id: 'prod-2',
        code: 'BEB-003',
        description: 'Gaseosa Inca Kola 1.5L',
        category: 'Bebidas',
        status: 'AGOTADO',
      };
      const bajaProd: ProductItem = {
        ...existingProduct,
        id: 'prod-3',
        code: 'LIM-009',
        description: 'Detergente 500g',
        category: 'Limpieza',
        status: 'BAJA',
      };
      catalogApiSpy.listProducts.and.returnValue(of([existingProduct, agotadoProd, bajaProd]));

      fixture = TestBed.createComponent(CatalogPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Assert default Activos filter
      expect(component.statusFilter()).toBe('ACTIVO');
      expect(component.statusCounts()).toEqual({ ACTIVO: 1, AGOTADO: 1, BAJA: 1, TODOS: 3 });
      expect(component.paginatedProducts().map((p) => p.code)).toEqual(['ABA-001']);

      // Act: mark ABA-001 as agotado
      const markAgotadoBtn = fixture.nativeElement.querySelector(
        '[data-testid="catalog-mark-agotado-btn-ABA-001"]',
      ) as HTMLButtonElement;
      markAgotadoBtn.click();
      expect(catalogApiSpy.updateProductStatus).toHaveBeenCalledWith('prod-1', 'AGOTADO');

      // Switch to Agotados tab and click Reponer stock
      component.selectStatusFilter('AGOTADO');
      fixture.detectChanges();
      const agotadoBadge = fixture.nativeElement.querySelector(
        '[data-testid="catalog-status-badge-BEB-003"]',
      ) as HTMLElement;
      expect(agotadoBadge.textContent?.trim()).toBe('Agotado');

      const restockBtn = fixture.nativeElement.querySelector(
        '[data-testid="catalog-restock-btn-BEB-003"]',
      ) as HTMLButtonElement;
      restockBtn.click();
      expect(catalogApiSpy.updateProductStatus).toHaveBeenCalledWith('prod-2', 'ACTIVO');

      // Switch to Dados de baja tab and click Reactivar
      component.selectStatusFilter('BAJA');
      fixture.detectChanges();
      const reactivateBtn = fixture.nativeElement.querySelector(
        '[data-testid="catalog-toggle-status-btn-LIM-009"]',
      ) as HTMLButtonElement;
      expect(reactivateBtn.textContent?.trim()).toBe('Reactivar');
      reactivateBtn.click();
      expect(catalogApiSpy.updateProductStatus).toHaveBeenCalledWith('prod-3', 'ACTIVO');

      // Switch to Todos
      component.selectStatusFilter('TODOS');
      fixture.detectChanges();
      expect(component.filteredProducts().length).toBe(3);
    });

    it('should paginate 8 products per page with Prev/Next and reset to page 1 on filter or search change', () => {
      // Arrange: 10 ACTIVO products
      const manyProducts: ProductItem[] = Array.from({ length: 10 }, (_, idx) => ({
        ...existingProduct,
        id: `prod-${idx + 1}`,
        code: `ABA-${String(idx + 1).padStart(3, '0')}`,
        description: `Producto ${idx + 1}`,
        status: 'ACTIVO',
      }));
      catalogApiSpy.listProducts.and.returnValue(of(manyProducts));

      fixture = TestBed.createComponent(CatalogPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();

      // Assert page 1
      expect(component.totalPages()).toBe(2);
      expect(component.paginatedProducts().length).toBe(8);
      expect(
        fixture.nativeElement.querySelector('[data-testid="catalog-page-indicator"]')?.textContent?.trim(),
      ).toBe('Pagina 1 de 2');

      // Act: go to page 2
      const nextBtn = fixture.nativeElement.querySelector(
        '[data-testid="catalog-page-next"]',
      ) as HTMLButtonElement;
      nextBtn.click();
      fixture.detectChanges();
      expect(component.safeCurrentPage()).toBe(2);
      expect(component.paginatedProducts().length).toBe(2);
      expect(
        fixture.nativeElement.querySelector('[data-testid="catalog-page-indicator"]')?.textContent?.trim(),
      ).toBe('Pagina 2 de 2');

      // Search change resets page to 1
      component.onSearchChange('Producto 1');
      fixture.detectChanges();
      expect(component.safeCurrentPage()).toBe(1);

      // Go to page 2 again and change status chip -> resets page to 1
      component.onSearchChange('');
      fixture.detectChanges();
      component.goToNextPage();
      expect(component.safeCurrentPage()).toBe(2);
      component.selectStatusFilter('TODOS');
      fixture.detectChanges();
      expect(component.safeCurrentPage()).toBe(1);
    });
  });
});
