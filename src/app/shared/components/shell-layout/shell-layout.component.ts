import { Component, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { UserRole } from '../../../core/models/domain.models';
import { OfflineConnectivityService } from '../../../core/offline/offline-connectivity.service';
import { OfflineQueueService } from '../../../core/offline/offline-queue.service';
import { extractErrorMessage } from '../../../core/utils/format.util';
import {
  finishDialogOutsidePointer,
  startDialogOutsidePointer,
  syncNativeDialogOpen,
} from '../../utils/dialog.util';
import { HelpCenterModalComponent } from '../help-center-modal/help-center-modal.component';
import { OutlineIconComponent } from '../outline-icon/outline-icon.component';
import { OutlineIconName } from '../outline-icon/outline-icon.registry';
import { ProfileAccountModalComponent } from '../profile-account-modal/profile-account-modal.component';

interface NavEntry {
  id: string;
  label: string;
  route: string;
  queryParams?: Record<string, string>;
  icon: OutlineIconName;
  primaryMobile: boolean;
}

const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN_SISTEMA: 'Administrador del sistema',
  ADMIN_NEGOCIO: 'Administrador del negocio',
  CLIENTE: 'Cliente',
};

const PASSWORD_POLICY_REGEX = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

const ROLE_NAV_ENTRIES: Record<UserRole, NavEntry[]> = {
  ADMIN_SISTEMA: [
    { id: 'stores', label: 'Tiendas', route: '/admin/stores', icon: 'home', primaryMobile: true },
    { id: 'users', label: 'Usuarios', route: '/admin/users', icon: 'team', primaryMobile: true },
    {
      id: 'requests',
      label: 'Solicitudes',
      route: '/admin/users',
      queryParams: { tab: 'requests' },
      icon: 'document',
      primaryMobile: true,
    },
    { id: 'rate-caps', label: 'Topes BCRP', route: '/admin/rate-caps', icon: 'shield', primaryMobile: true },
    { id: 'audit', label: 'Auditoria', route: '/admin/audit', icon: 'journal', primaryMobile: true },
  ],
  ADMIN_NEGOCIO: [
    { id: 'clients', label: 'Clientes', route: '/store/clients', icon: 'team', primaryMobile: true },
    { id: 'pos', label: 'Vender', route: '/store/pos', icon: 'billing', primaryMobile: true },
    { id: 'accounts', label: 'Cuentas', route: '/store/accounts', icon: 'journal', primaryMobile: true },
    { id: 'collections', label: 'Cobrar', route: '/store/collections', icon: 'coins', primaryMobile: true },
    { id: 'catalog', label: 'Catalogo', route: '/store/catalog', icon: 'collection', primaryMobile: false },
    { id: 'simulator', label: 'Simulador', route: '/store/simulator', icon: 'math', primaryMobile: false },
    { id: 'cutoffs', label: 'Listas al corte', route: '/store/cutoffs', icon: 'calendar', primaryMobile: false },
  ],
  CLIENTE: [
    { id: 'account', label: 'Mi cuenta', route: '/client/account', icon: 'home', primaryMobile: true },
    { id: 'purchases', label: 'Compras', route: '/client/purchases', icon: 'billing', primaryMobile: true },
    { id: 'payments', label: 'Pagos', route: '/client/payments', icon: 'done', primaryMobile: true },
  ],
};

/**
 * Responsive 3-state application shell providing desktop 248px sidebar, tablet top nav,
 * mobile fixed bottom nav, offline sync banner, and self-service password modal.
 */
@Component({
  selector: 'app-shell-layout',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    FormsModule,
    OutlineIconComponent,
    HelpCenterModalComponent,
    ProfileAccountModalComponent,
  ],
  template: `
    <div class="min-h-dvh bg-paper text-ink">
      <a
        href="#main-content"
        class="visually-hidden inline-flex items-center px-4 py-2 bg-emerald text-white text-sm font-bold rounded-[8px] focus:fixed focus:top-3 focus:left-3 focus:z-50"
      >
        Ir al contenido principal
      </a>

      <!-- Desktop fixed left sidebar (>=1024px) -->
      <aside
        aria-label="Navegacion principal"
        class="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:w-[248px] bg-white border-r border-border z-30 print:hidden"
      >
        <div class="p-5 border-b border-border">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-[10px] bg-emerald text-white font-extrabold text-lg flex items-center justify-center shrink-0">
              C
            </div>
            <div class="min-w-0">
              <p class="text-base font-extrabold text-ink leading-tight truncate">Credi</p>
              <p class="text-xs text-muted truncate">
                {{ user()?.storeName || 'Finanzas de barrio' }}
              </p>
            </div>
          </div>
          <div class="mt-3 rounded-[8px] bg-paper border border-border px-3 py-2">
            <p class="text-xs font-semibold text-ink truncate">{{ user()?.fullName || 'Sesion activa' }}</p>
            <p class="text-[11px] text-emerald font-medium truncate">{{ roleLabel() }}</p>
          </div>
        </div>

        <nav class="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Menu por perfil">
          @for (item of navEntries(); track item.id) {
            <a
              [routerLink]="item.route"
              [queryParams]="item.queryParams ?? null"
              routerLinkActive="bg-emerald-soft text-emerald font-bold"
              [routerLinkActiveOptions]="
                item.route === '/admin/users'
                  ? { exact: true, queryParams: 'exact', paths: 'exact', matrixParams: 'ignored', fragment: 'ignored' }
                  : { exact: false, queryParams: 'ignored', paths: 'subset', matrixParams: 'ignored', fragment: 'ignored' }
              "
              [attr.data-testid]="'nav-sidebar-' + item.id"
              class="flex items-center gap-3 min-h-[44px] px-3 rounded-[10px] text-sm font-medium text-slate hover:bg-gray-100 hover:text-ink transition-colors"
            >
              <app-outline-icon [name]="item.icon" [size]="18"></app-outline-icon>
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>

        <div class="p-3 border-t border-border space-y-1">
          <button
            type="button"
            (click)="openHelpCenter()"
            data-testid="nav-sidebar-help"
            class="w-full flex items-center gap-3 min-h-[44px] px-3 rounded-[10px] text-sm font-medium text-slate hover:bg-gray-100 hover:text-ink transition-colors"
          >
            <app-outline-icon name="question-mark" [size]="18"></app-outline-icon>
            <span>Ayuda</span>
          </button>
          <button
            type="button"
            (click)="logout()"
            data-testid="nav-sidebar-logout"
            class="w-full flex items-center gap-3 min-h-[44px] px-3 rounded-[10px] text-sm font-medium text-danger hover:bg-danger-bg transition-colors"
          >
            <app-outline-icon name="logout" [size]="18"></app-outline-icon>
            <span>Salir</span>
          </button>
        </div>
      </aside>

      <!-- Mobile & Tablet top header (<1024px) -->
      <header class="lg:hidden sticky top-0 z-20 bg-white border-b border-border print:hidden">
        <div class="px-4 py-2.5 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-9 h-9 rounded-[9px] bg-emerald text-white font-extrabold text-base flex items-center justify-center shrink-0">
              C
            </div>
            <div class="min-w-0">
              <p class="text-xs font-medium text-emerald truncate">
                {{ contextSubtitle() || roleLabel() }}
              </p>
              <p class="text-sm font-extrabold text-ink truncate">
                {{ pageTitle() || 'Credi' }}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              (click)="openHelpCenter()"
              aria-label="Centro de ayuda"
              data-testid="nav-topbar-help"
              class="min-w-[44px] min-h-[44px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-[10px] text-xs font-semibold text-emerald hover:bg-emerald-soft"
            >
              <app-outline-icon name="question-mark" [size]="17"></app-outline-icon>
              <span class="hidden sm:inline">Ayuda</span>
            </button>
            <button
              type="button"
              (click)="logout()"
              aria-label="Cerrar sesion"
              data-testid="nav-topbar-logout"
              class="min-w-[44px] min-h-[44px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-[10px] text-xs font-semibold text-slate hover:text-danger hover:bg-danger-bg"
            >
              <app-outline-icon name="logout" [size]="17"></app-outline-icon>
              <span class="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>

        <!-- Tablet horizontal navigation strip (640px - 1023px) -->
        <nav
          aria-label="Navegacion tableta"
          class="hidden sm:flex items-center gap-1 px-4 pb-2 overflow-x-auto"
        >
          @for (item of navEntries(); track item.id) {
            <a
              [routerLink]="item.route"
              [queryParams]="item.queryParams ?? null"
              routerLinkActive="bg-emerald-soft text-emerald font-bold"
              [routerLinkActiveOptions]="
                item.route === '/admin/users'
                  ? { exact: true, queryParams: 'exact', paths: 'exact', matrixParams: 'ignored', fragment: 'ignored' }
                  : { exact: false, queryParams: 'ignored', paths: 'subset', matrixParams: 'ignored', fragment: 'ignored' }
              "
              [attr.data-testid]="'nav-tablet-' + item.id"
              class="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-[10px] text-xs font-semibold text-slate hover:bg-gray-100 whitespace-nowrap"
            >
              <app-outline-icon [name]="item.icon" [size]="16"></app-outline-icon>
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>
      </header>

      <!-- Main content container -->
      <div class="lg:pl-[248px] min-h-dvh safe-pb print:pl-0 print:pb-0">
        <!-- Responsive account utility strip & offline/sync banner -->
        <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            @if (connectivity.isOffline()) {
              <div
                role="status"
                aria-live="polite"
                data-testid="offline-mode-banner"
                class="inline-flex flex-wrap items-center gap-2 rounded-[10px] border border-grace-border bg-grace-bg px-3 py-1.5 text-xs font-semibold text-grace-text"
              >
                <app-outline-icon name="disconnected" [size]="15"></app-outline-icon>
                <span>Modo sin conexion activo. Lectura local disponible.</span>
              </div>
            } @else if (offlineSyncMessage()) {
              <div
                role="status"
                aria-live="polite"
                data-testid="offline-mode-banner"
                class="inline-flex flex-wrap items-center gap-2 rounded-[10px] border border-emerald/25 bg-emerald-soft px-3 py-1.5 text-xs font-semibold text-emerald"
              >
                <app-outline-icon name="cloud" [size]="15"></app-outline-icon>
                <span>{{ offlineSyncMessage() }}</span>
              </div>
            }

            @if (pendingQueueCount() > 0) {
              <span
                data-testid="offline-queue-badge"
                class="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900 tabular-nums"
              >
                {{ pendingQueueCount() }} {{ pendingQueueCount() === 1 ? 'pendiente' : 'pendientes' }}
              </span>
              <button
                type="button"
                (click)="syncPendingQueue()"
                [disabled]="offlineQueue.isSyncing() || connectivity.isOffline()"
                data-testid="offline-sync-btn"
                class="inline-flex items-center justify-center gap-1.5 rounded-[9px] border border-emerald/30 bg-white px-3 min-w-[44px] min-h-[44px] text-xs font-bold text-emerald hover:bg-emerald-soft disabled:opacity-50"
              >
                <app-outline-icon
                  name="restore"
                  [size]="14"
                  [class.animate-spin]="offlineQueue.isSyncing()"
                ></app-outline-icon>
                <span>{{ offlineQueue.isSyncing() ? 'Sincronizando...' : 'Sincronizar ahora' }}</span>
              </button>
            }
          </div>

          <div class="flex items-center gap-2 shrink-0 ml-auto">
            <button
              type="button"
              (click)="openProfileModal()"
              data-testid="shell-profile-btn"
              class="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[10px] border border-border bg-white text-xs font-semibold text-ink hover:bg-gray-50 transition-colors"
            >
              <app-outline-icon name="user" [size]="15" class="text-emerald"></app-outline-icon>
              <span>Mi perfil</span>
            </button>
            <button
              type="button"
              (click)="openChangePasswordDialog()"
              data-testid="shell-change-password-btn"
              class="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[10px] border border-border bg-white text-xs font-semibold text-ink hover:bg-gray-50 transition-colors"
            >
              <app-outline-icon name="key" [size]="15" class="text-emerald"></app-outline-icon>
              <span>Cambiar clave</span>
            </button>
          </div>
        </div>

        <main id="main-content" tabindex="-1" class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 focus:outline-none">
          <ng-content />
        </main>
      </div>

      <!-- Mobile fixed bottom navigation (<640px) -->
      <nav
        aria-label="Navegacion inferior movil"
        style="padding-bottom: env(safe-area-inset-bottom, 0px);"
        class="sm:hidden fixed inset-x-0 bottom-0 z-30 bg-white border-t border-border print:hidden"
      >
        <div
          class="grid"
          [class.grid-cols-4]="role() === 'CLIENTE'"
          [class.grid-cols-5]="role() === 'ADMIN_NEGOCIO' || role() === 'ADMIN_SISTEMA'"
        >
          @for (item of mobilePrimaryEntries(); track item.id) {
            <a
              [routerLink]="item.route"
              [queryParams]="item.queryParams ?? null"
              routerLinkActive="text-emerald font-bold"
              [routerLinkActiveOptions]="
                item.route === '/admin/users'
                  ? { exact: true, queryParams: 'exact', paths: 'exact', matrixParams: 'ignored', fragment: 'ignored' }
                  : { exact: false, queryParams: 'ignored', paths: 'subset', matrixParams: 'ignored', fragment: 'ignored' }
              "
              [attr.data-testid]="'nav-mobile-' + item.id"
              class="flex flex-col items-center justify-center gap-0.5 min-h-[56px] py-1.5 px-1 text-[11px] font-medium text-slate hover:text-emerald"
            >
              <app-outline-icon [name]="item.icon" [size]="20"></app-outline-icon>
              <span class="truncate max-w-full">{{ item.label }}</span>
            </a>
          }

          @if (role() === 'CLIENTE') {
            <button
              type="button"
              (click)="openHelpCenter()"
              data-testid="nav-mobile-help"
              class="flex flex-col items-center justify-center gap-0.5 min-h-[56px] py-1.5 px-1 text-[11px] font-medium text-slate hover:text-emerald"
            >
              <app-outline-icon name="question-mark" [size]="20"></app-outline-icon>
              <span>Ayuda</span>
            </button>
          }

          @if (role() === 'ADMIN_NEGOCIO') {
            <button
              type="button"
              (click)="moreSheetOpen.set(true)"
              [attr.aria-expanded]="moreSheetOpen()"
              data-testid="nav-mobile-more"
              class="flex flex-col items-center justify-center gap-0.5 min-h-[56px] py-1.5 px-1 text-[11px] font-medium text-slate hover:text-emerald"
            >
              <app-outline-icon name="more" [size]="20"></app-outline-icon>
              <span>Mas</span>
            </button>
          }
        </div>
      </nav>

      <!-- Mobile "Mas" native bottom-sheet <dialog> for Store Admin secondary routes -->
      <dialog
        #moreSheetDialog
        [attr.closedby]="'any'"
        aria-label="Mas opciones del negocio"
        data-testid="mobile-more-sheet"
        (close)="onMoreSheetNativeClose()"
        (pointerdown)="onMorePointerDown($event)"
        (pointerup)="onMorePointerUp($event)"
        style="padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px)); margin-bottom: 0; margin-top: auto; width: 100%; max-width: 100%;"
        class="sm:hidden bg-white rounded-t-[16px] border-t border-border p-4 space-y-2 shadow-2xl"
      >
        <div class="flex items-center justify-between pb-2 border-b border-border">
          <p class="text-sm font-bold text-ink">Mas opciones</p>
          <button
            type="button"
            (click)="closeMoreSheet()"
            aria-label="Cerrar menu"
            data-testid="mobile-more-close"
            class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] text-slate hover:bg-gray-100"
          >
            <app-outline-icon name="close" [size]="20"></app-outline-icon>
          </button>
        </div>

        @for (item of mobileSecondaryEntries(); track item.id) {
          <a
            [routerLink]="item.route"
            (click)="closeMoreSheet()"
            routerLinkActive="bg-emerald-soft text-emerald font-bold"
            [attr.data-testid]="'nav-sheet-' + item.id"
            class="flex items-center gap-3 min-h-[48px] px-3 rounded-[10px] text-sm font-semibold text-ink hover:bg-gray-100"
          >
            <app-outline-icon [name]="item.icon" [size]="19" class="text-emerald"></app-outline-icon>
            <span>{{ item.label }}</span>
          </a>
        }

        <button
          type="button"
          (click)="closeMoreSheet(); openHelpCenter()"
          data-testid="nav-sheet-help"
          class="w-full flex items-center gap-3 min-h-[48px] px-3 rounded-[10px] text-sm font-semibold text-ink hover:bg-gray-100"
        >
          <app-outline-icon name="question-mark" [size]="19" class="text-emerald"></app-outline-icon>
          <span>Centro de ayuda</span>
        </button>

        <button
          type="button"
          (click)="closeMoreSheet(); logout()"
          data-testid="nav-sheet-logout"
          class="w-full flex items-center gap-3 min-h-[48px] px-3 rounded-[10px] text-sm font-semibold text-danger hover:bg-danger-bg"
        >
          <app-outline-icon name="logout" [size]="19"></app-outline-icon>
          <span>Cerrar sesion</span>
        </button>
      </dialog>

      <!-- Self-service Change Password native <dialog> -->
      <dialog
        #changePwdDialog
        [attr.closedby]="'any'"
        aria-labelledby="change-password-title"
        data-testid="change-password-dialog"
        (close)="onChangePwdNativeClose()"
        (pointerdown)="onPwdPointerDown($event)"
        (pointerup)="onPwdPointerUp($event)"
        class="credi-dialog"
      >
        <div class="flex items-center justify-between px-5 py-4 border-b border-border bg-paper shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-9 h-9 rounded-[10px] bg-emerald-soft text-emerald flex items-center justify-center shrink-0">
              <app-outline-icon name="key" [size]="18"></app-outline-icon>
            </div>
            <div class="min-w-0">
              <h2 id="change-password-title" class="text-base font-bold text-ink truncate">
                Cambiar contrasena
              </h2>
              <p class="text-xs text-slate truncate">
                Actualiza tu clave de acceso de forma segura
              </p>
            </div>
          </div>
          <button
            type="button"
            (click)="closeChangePasswordDialog()"
            aria-label="Cerrar dialogo de contrasena"
            data-testid="change-password-close-btn"
            class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] text-slate hover:bg-gray-100"
          >
            <app-outline-icon name="close" [size]="20"></app-outline-icon>
          </button>
        </div>

        <form (ngSubmit)="submitChangePassword()" class="p-5 space-y-4 overflow-y-auto">
          @if (changePwdError()) {
            <div
              role="alert"
              data-testid="change-password-error"
              class="rounded-[10px] border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {{ changePwdError() }}
            </div>
          }
          @if (changePwdSuccess()) {
            <div
              role="status"
              data-testid="change-password-success"
              class="rounded-[10px] border border-emerald/25 bg-emerald-soft px-3.5 py-2.5 text-xs font-semibold text-emerald"
            >
              {{ changePwdSuccess() }}
            </div>
          }

          <div>
            <label for="shell-current-password" class="block text-sm font-semibold text-ink mb-1.5">
              Contrasena actual
            </label>
            <div class="credi-input-group">
              <span class="credi-input-group-addon">
                <app-outline-icon name="padlock" [size]="17"></app-outline-icon>
              </span>
              <input
                id="shell-current-password"
                name="currentPassword"
                data-dialog-autofocus
                [type]="showCurrentPwd() ? 'text' : 'password'"
                [(ngModel)]="currentPassword"
                autocomplete="current-password"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                placeholder="Ingresa tu clave actual"
                data-testid="change-password-current-input"
                class="credi-input-group-control"
              />
              <button
                type="button"
                (click)="showCurrentPwd.set(!showCurrentPwd())"
                [attr.aria-pressed]="showCurrentPwd()"
                aria-label="Mostrar u ocultar contrasena actual"
                data-testid="change-password-current-toggle"
                class="credi-input-group-btn"
              >
                <app-outline-icon [name]="showCurrentPwd() ? 'hidden' : 'eye'" [size]="18"></app-outline-icon>
              </button>
            </div>
          </div>

          <div>
            <label for="new-password-input" class="block text-sm font-semibold text-ink mb-1.5">
              Nueva contrasena
            </label>
            <div class="credi-input-group">
              <span class="credi-input-group-addon">
                <app-outline-icon name="key" [size]="17"></app-outline-icon>
              </span>
              <input
                id="new-password-input"
                name="newPassword"
                [type]="showNewPwd() ? 'text' : 'password'"
                [(ngModel)]="newPassword"
                autocomplete="new-password"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                placeholder="Minimo 8 caracteres"
                data-testid="change-password-new-input"
                class="credi-input-group-control"
              />
              <button
                type="button"
                (click)="showNewPwd.set(!showNewPwd())"
                [attr.aria-pressed]="showNewPwd()"
                aria-label="Mostrar u ocultar nueva contrasena"
                data-testid="change-password-new-toggle"
                class="credi-input-group-btn"
              >
                <app-outline-icon [name]="showNewPwd() ? 'hidden' : 'eye'" [size]="18"></app-outline-icon>
              </button>
            </div>
          </div>

          <div>
            <label for="confirm-password-input" class="block text-sm font-semibold text-ink mb-1.5">
              Confirmar nueva contrasena
            </label>
            <div class="credi-input-group">
              <span class="credi-input-group-addon">
                <app-outline-icon name="checkmark" [size]="17"></app-outline-icon>
              </span>
              <input
                id="confirm-password-input"
                name="confirmPassword"
                [type]="showConfirmPwd() ? 'text' : 'password'"
                [(ngModel)]="confirmPassword"
                autocomplete="new-password"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                placeholder="Repite tu nueva contrasena"
                data-testid="change-password-confirm-input"
                class="credi-input-group-control"
              />
              <button
                type="button"
                (click)="showConfirmPwd.set(!showConfirmPwd())"
                [attr.aria-pressed]="showConfirmPwd()"
                aria-label="Mostrar u ocultar confirmacion de contrasena"
                data-testid="change-password-confirm-toggle"
                class="credi-input-group-btn"
              >
                <app-outline-icon [name]="showConfirmPwd() ? 'hidden' : 'eye'" [size]="18"></app-outline-icon>
              </button>
            </div>
          </div>

          <div class="pt-2 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              (click)="closeChangePasswordDialog()"
              data-testid="change-password-cancel-btn"
              class="credi-btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              [disabled]="changePwdSubmitting()"
              data-testid="change-password-submit-btn"
              class="credi-btn-primary"
            >
              {{ changePwdSubmitting() ? 'Guardando...' : 'Actualizar clave' }}
            </button>
          </div>
        </form>
      </dialog>

      <app-help-center-modal
        [isOpen]="helpModalOpen()"
        [initialRole]="role() || 'ADMIN_NEGOCIO'"
        (closed)="helpModalOpen.set(false)"
      />

      <app-profile-account-modal
        [isOpen]="profileModalOpen()"
        (closed)="profileModalOpen.set(false)"
      />
    </div>
  `,
})
export class ShellLayoutComponent {
  private readonly authService = inject(AuthService);
  public readonly connectivity = inject(OfflineConnectivityService);
  public readonly offlineQueue = inject(OfflineQueueService);

  /** Optional page heading shown on compact mobile/tablet headers. */
  public readonly pageTitle = input<string>('');

  /** Optional context line shown above pageTitle on mobile/tablet headers. */
  public readonly contextSubtitle = input<string>('');

  /** Current user profile signal exposed to template. */
  public readonly user = this.authService.user;

  /** Current user role signal. */
  public readonly role = this.authService.role;

  /** Human-readable Spanish label for the authenticated role. */
  public readonly roleLabel = computed(() => {
    const current = this.role();
    return current ? ROLE_LABELS[current] : 'Credi';
  });

  /** Full list of route entries for the authenticated role. */
  public readonly navEntries = computed<NavEntry[]>(() => {
    const current = this.role();
    return current ? ROLE_NAV_ENTRIES[current] : [];
  });

  /** Primary bottom navigation entries visible on small mobile screens. */
  public readonly mobilePrimaryEntries = computed<NavEntry[]>(() =>
    this.navEntries().filter((entry) => entry.primaryMobile),
  );

  /** Secondary entries placed inside the Store Admin "Mas" bottom sheet on mobile. */
  public readonly mobileSecondaryEntries = computed<NavEntry[]>(() =>
    this.navEntries().filter((entry) => !entry.primaryMobile),
  );

  /** Pending queued operations count for the authenticated user. */
  public readonly pendingQueueCount = computed(() =>
    this.offlineQueue.countForUser(this.user()?.id),
  );

  /** Latest status alert from the offline synchronization service. */
  public readonly offlineSyncMessage = this.offlineQueue.lastSyncMessage;

  /** Controls visibility of the mobile "Mas" bottom sheet. */
  public readonly moreSheetOpen = signal(false);

  /** Controls visibility of the Help Center modal. */
  public readonly helpModalOpen = signal(false);

  /** Controls visibility of the self-service profile and closure modal. */
  public readonly profileModalOpen = signal(false);

  /** Controls visibility of the self-service change-password modal. */
  public readonly changePwdOpen = signal(false);
  public readonly showCurrentPwd = signal(false);
  public readonly showNewPwd = signal(false);
  public readonly showConfirmPwd = signal(false);
  public readonly changePwdSubmitting = signal(false);
  public readonly changePwdError = signal('');
  public readonly changePwdSuccess = signal('');

  public currentPassword = '';
  public newPassword = '';
  public confirmPassword = '';

  private readonly moreSheetDialogRef = viewChild<ElementRef<HTMLDialogElement>>('moreSheetDialog');
  private readonly changePwdDialogRef = viewChild<ElementRef<HTMLDialogElement>>('changePwdDialog');
  private moreStartedOutside = false;
  private pwdStartedOutside = false;
  private wasOffline = !this.connectivity.isOnline();

  constructor() {
    effect(() => {
      syncNativeDialogOpen(this.moreSheetDialogRef()?.nativeElement, this.moreSheetOpen());
    });

    effect(() => {
      syncNativeDialogOpen(this.changePwdDialogRef()?.nativeElement, this.changePwdOpen());
    });

    // Auto-sync queued POS sales when browser transitions from offline back to online.
    effect(() => {
      const online = this.connectivity.isOnline();
      const userId = this.user()?.id;
      const pending = this.pendingQueueCount();
      if (online && this.wasOffline && userId && pending > 0) {
        this.offlineQueue.syncAll(userId).subscribe();
      }
      this.wasOffline = !online;
    });
  }

  /**
   * Opens the role-contextual Help Center modal.
   */
  public openHelpCenter(): void {
    this.helpModalOpen.set(true);
  }

  /**
   * Opens the authenticated user profile, data rights, and closure modal.
   */
  public openProfileModal(): void {
    this.profileModalOpen.set(true);
  }

  /**
   * Opens the native self-service Change Password dialog and resets prior feedback.
   */
  public openChangePasswordDialog(): void {
    this.currentPassword = '';
    this.newPassword = '';
    this.confirmPassword = '';
    this.showCurrentPwd.set(false);
    this.showNewPwd.set(false);
    this.showConfirmPwd.set(false);
    this.changePwdError.set('');
    this.changePwdSuccess.set('');
    this.changePwdOpen.set(true);
  }

  /**
   * Closes the self-service Change Password dialog.
   */
  public closeChangePasswordDialog(): void {
    this.changePwdOpen.set(false);
  }

  /**
   * Submits POST /api/auth/change-password after validating strength and confirmation match.
   */
  public submitChangePassword(): void {
    this.changePwdError.set('');
    this.changePwdSuccess.set('');

    if (!this.currentPassword || !this.newPassword || !this.confirmPassword) {
      this.changePwdError.set('Completa los tres campos de contrasena.');
      return;
    }
    if (!PASSWORD_POLICY_REGEX.test(this.newPassword)) {
      this.changePwdError.set(
        'La nueva contrasena debe tener al menos 8 caracteres, con mayuscula, numero y simbolo.',
      );
      return;
    }
    if (this.newPassword === this.currentPassword) {
      this.changePwdError.set('La nueva contrasena debe ser distinta a la actual.');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.changePwdError.set('La confirmacion no coincide con la nueva contrasena.');
      return;
    }

    this.changePwdSubmitting.set(true);
    this.authService
      .changePassword({
        currentPassword: this.currentPassword,
        newPassword: this.newPassword,
      })
      .subscribe({
        next: (res) => {
          this.changePwdSubmitting.set(false);
          this.changePwdSuccess.set(res.message || 'Contrasena actualizada correctamente.');
          this.currentPassword = '';
          this.newPassword = '';
          this.confirmPassword = '';
        },
        error: (err: unknown) => {
          this.changePwdSubmitting.set(false);
          this.changePwdError.set(
            extractErrorMessage(err, 'No se pudo actualizar la contrasena. Verifica tu clave actual.'),
          );
        },
      });
  }

  /**
   * Manually triggers synchronization of queued offline POS purchases.
   */
  public syncPendingQueue(): void {
    const userId = this.user()?.id;
    if (!userId) {
      return;
    }
    this.offlineQueue.syncAll(userId).subscribe();
  }

  /**
   * Closes the mobile "Mas" bottom sheet.
   */
  public closeMoreSheet(): void {
    this.moreSheetOpen.set(false);
  }

  public onMoreSheetNativeClose(): void {
    if (this.moreSheetOpen()) {
      this.moreSheetOpen.set(false);
    }
  }

  public onChangePwdNativeClose(): void {
    if (this.changePwdOpen()) {
      this.changePwdOpen.set(false);
    }
  }

  public onMorePointerDown(event: PointerEvent): void {
    const dialog = this.moreSheetDialogRef()?.nativeElement;
    if (dialog) {
      this.moreStartedOutside = startDialogOutsidePointer(event, dialog);
    }
  }

  public onMorePointerUp(event: PointerEvent): void {
    const dialog = this.moreSheetDialogRef()?.nativeElement;
    if (dialog && finishDialogOutsidePointer(this.moreStartedOutside, event, dialog)) {
      this.moreSheetOpen.set(false);
    }
    this.moreStartedOutside = false;
  }

  public onPwdPointerDown(event: PointerEvent): void {
    const dialog = this.changePwdDialogRef()?.nativeElement;
    if (dialog) {
      this.pwdStartedOutside = startDialogOutsidePointer(event, dialog);
    }
  }

  public onPwdPointerUp(event: PointerEvent): void {
    const dialog = this.changePwdDialogRef()?.nativeElement;
    if (dialog && finishDialogOutsidePointer(this.pwdStartedOutside, event, dialog)) {
      this.changePwdOpen.set(false);
    }
    this.pwdStartedOutside = false;
  }

  /**
   * Signs out the authenticated user and redirects to /login.
   */
  public logout(): void {
    this.authService.logout(true);
  }
}
