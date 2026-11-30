/**
 * Unit test suite for ForcePasswordChangePageComponent (/cambiar-clave).
 * Verifies mandatory password replacement validation, ARIA semantics, submission, and logout.
 */
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { UserProfile, UserRole } from '../../core/models/domain.models';
import { ForcePasswordChangePageComponent } from './force-password-change-page.component';

describe('ForcePasswordChangePageComponent', () => {
  let fixture: ComponentFixture<ForcePasswordChangePageComponent>;
  let component: ForcePasswordChangePageComponent;
  let authSpy: jasmine.SpyObj<AuthService>;
  let router: Router;

  const userSignal = signal<UserProfile | null>({
    id: 'user-1',
    role: 'ADMIN_NEGOCIO',
    storeId: 'store-1',
    storeName: 'Bodega El Sol',
    clientId: null,
    clientCode: null,
    email: 'dueno@elsol.pe',
    fullName: 'Rosa Quispe',
    mustChangePassword: true,
  });
  const roleSignal = signal<UserRole | null>('ADMIN_NEGOCIO');

  beforeEach(async () => {
    authSpy = jasmine.createSpyObj<AuthService>(
      'AuthService',
      ['changePassword', 'getDefaultRouteForRole', 'logout'],
      {
        user: userSignal.asReadonly(),
        role: roleSignal.asReadonly(),
      },
    );
    authSpy.changePassword.and.returnValue(of({ message: 'Clave actualizada.' }));
    authSpy.getDefaultRouteForRole.and.returnValue('/store/clients');

    await TestBed.configureTestingModule({
      imports: [ForcePasswordChangePageComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: authSpy }],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    fixture = TestBed.createComponent(ForcePasswordChangePageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  describe('GoodPathTests', () => {
    it('should submit valid new password and redirect to the user role default route', () => {
      // Arrange
      component.passwordForm.setValue({
        currentPassword: 'TempPassword1!',
        newPassword: 'PersonalKey2@',
        confirmPassword: 'PersonalKey2@',
      });

      // Act
      component.submitChange();
      fixture.detectChanges();

      // Assert
      expect(authSpy.changePassword).toHaveBeenCalledOnceWith({
        currentPassword: 'TempPassword1!',
        newPassword: 'PersonalKey2@',
      });
      expect(router.navigate).toHaveBeenCalledWith(['/store/clients']);
      expect(component.submitting()).toBeFalse();
    });
  });

  describe('BadPathTests', () => {
    it('should validate policy, mismatch, distinctness, and surface API errors', () => {
      // Arrange
      authSpy.changePassword.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 400,
              error: { message: 'La clave temporal es incorrecta.' },
            }),
        ),
      );

      // Act
      component.submitChange();
      fixture.detectChanges();
      const emptyErr = fixture.nativeElement.querySelector(
        '[data-testid="force-current-password-error"]',
      ) as HTMLElement;

      component.passwordForm.setValue({
        currentPassword: 'TempPassword1!',
        newPassword: 'TempPassword1!',
        confirmPassword: 'DifferentPassword2@',
      });
      component.submitChange();
      fixture.detectChanges();
      const distinctErr = fixture.nativeElement.querySelector(
        '[data-testid="force-new-password-error"]',
      ) as HTMLElement;
      const mismatchErr = fixture.nativeElement.querySelector(
        '[data-testid="force-confirm-password-error"]',
      ) as HTMLElement;

      component.passwordForm.setValue({
        currentPassword: 'WrongTemp1!',
        newPassword: 'PersonalKey2@',
        confirmPassword: 'PersonalKey2@',
      });
      component.submitChange();
      fixture.detectChanges();
      const apiBanner = fixture.nativeElement.querySelector(
        '[data-testid="force-password-error-banner"]',
      ) as HTMLElement;

      // Assert
      expect(emptyErr.getAttribute('role')).toBe('alert');
      expect(distinctErr.textContent).toContain('distinta');
      expect(mismatchErr.textContent).toContain('no coincide');
      expect(apiBanner.textContent).toContain('La clave temporal es incorrecta.');
    });
  });

  describe('NeutralPathTests', () => {
    it('should render skip-to-main link, toggle visibility buttons, and call logout', () => {
      // Arrange
      const skipLink = fixture.nativeElement.querySelector('a.visually-hidden') as HTMLAnchorElement;
      const mainEl = fixture.nativeElement.querySelector('main#main-content') as HTMLElement;
      const logoutBtn = fixture.nativeElement.querySelector(
        '[data-testid="force-password-logout-btn"]',
      ) as HTMLButtonElement;

      // Act
      component.showCurrent.set(true);
      component.showNew.set(true);
      component.showConfirm.set(true);
      logoutBtn.click();
      fixture.detectChanges();

      // Assert
      expect(skipLink.getAttribute('href')).toBe('#main-content');
      expect(mainEl).not.toBeNull();
      expect(component.showCurrent()).toBeTrue();
      expect(component.showNew()).toBeTrue();
      expect(component.showConfirm()).toBeTrue();
      expect(authSpy.logout).toHaveBeenCalledWith(true);
    });
  });
});
