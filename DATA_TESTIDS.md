# Credi Frontend QA `data-testid` Catalog

Complete catalog of stable `data-testid` selectors across all 10 Credi screens, shared navigation shell, contextual help popovers, Help Center modal, and reusable UI state presenters.

---

## Shared Components

### Shell Layout (`src/app/shared/components/shell-layout/shell-layout.component.ts`)

Dynamic `item.id` values by authenticated role:
- `ADMIN_SISTEMA`: `stores`, `users`, `rate-caps`, `audit`
- `ADMIN_NEGOCIO`: `clients`, `pos`, `accounts`, `collections` (primary); `catalog`, `simulator`, `cutoffs` (sidebar & mobile "Más" sheet)
- `CLIENTE`: `account`, `purchases`, `payments`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `nav-sidebar-<item.id>` | Desktop sidebar navigation link (`>=1024px`) |
| `nav-sidebar-help` | Desktop sidebar Help Center button |
| `nav-sidebar-logout` | Desktop sidebar Sign Out button |
| `nav-topbar-help` | Mobile/tablet header Help Center button (`<1024px`) |
| `nav-topbar-logout` | Mobile/tablet header Sign Out button (`<1024px`) |
| `nav-tablet-<item.id>` | Tablet horizontal navigation strip link (`640px-1023px`) |
| `nav-mobile-<item.id>` | Mobile bottom navigation bar link (`<640px`) |
| `nav-mobile-help` | Mobile bottom navigation Help button (Client role) |
| `nav-mobile-more` | Mobile bottom navigation "Más" drawer trigger (Store Admin role) |
| `mobile-more-sheet` | Mobile "Más" bottom sheet native `<dialog>` |
| `mobile-more-close` | Mobile "Más" sheet close button |
| `nav-sheet-<item.id>` | Mobile "Más" sheet secondary route link (`catalog`, `simulator`, `cutoffs`) |
| `nav-sheet-help` | Mobile "Más" sheet Help Center button |
| `nav-sheet-logout` | Mobile "Más" sheet Sign Out button |
| `offline-mode-banner` | Reactive offline status / queue sync status alert banner |
| `offline-queue-badge` | Pending offline POS queue counter pill |
| `offline-sync-btn` | Manual "Sincronizar ahora" offline queue replay trigger |
| `shell-profile-btn` | Responsive header "Mi perfil" account modal trigger button |
| `shell-change-password-btn` | Responsive header "Cambiar clave" trigger button |
| `change-password-dialog` | Self-service password change native `<dialog>` |
| `change-password-close-btn` | Top-right close icon button inside password dialog |
| `change-password-error` | Password validation or API error banner |
| `change-password-success` | Password change confirmation alert |
| `change-password-current-input` | Current password input inside `.credi-input-group` |
| `change-password-current-toggle` | Show/hide current password toggle (`aria-pressed`) |
| `change-password-new-input` | New password input inside `.credi-input-group` |
| `change-password-new-toggle` | Show/hide new password toggle (`aria-pressed`) |
| `change-password-confirm-input` | Confirm new password input inside `.credi-input-group` |
| `change-password-confirm-toggle` | Show/hide confirm password toggle (`aria-pressed`) |
| `change-password-cancel-btn` | Cancel password change button |
| `change-password-submit-btn` | Submit password change button |

### Contextual Field Help (`src/app/shared/components/field-help/field-help.component.ts`)

Every `<app-field-help fieldKey="<key>" />` generates three selectors:

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `help-btn-<fieldKey>` | Clickable `?` trigger button (`>=44x44px` hit box) |
| `help-popover-<fieldKey>` | Dark `#111827` CDK Overlay dialog popover |
| `help-close-<fieldKey>` | Close button inside the help popover |

### Help Center Modal (`src/app/shared/components/help-center-modal/help-center-modal.component.ts`)

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `help-center-modal` | Help Center native `<dialog>` container |
| `help-center-close-btn` | Top-right close icon button |
| `help-tab-store` | Store Admin ("Tienda") guide tab |
| `help-tab-client` | Client ("Cliente") guide tab |
| `help-tab-admin` | System Admin ("Admin. sistema") guide tab |
| `help-center-done-btn` | Footer "Entendido" dismissal button |

### Self-Service Profile & Closure Modal (`src/app/shared/components/profile-account-modal/profile-account-modal.component.ts`)

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `profile-account-dialog` | Self-service profile & privacy rights native `<dialog>` |
| `profile-account-close-btn` | Top-right close icon button |
| `profile-save-error` | Profile update error banner |
| `profile-save-success` | Profile update confirmation banner |
| `profile-fullname-input` | Editable full name input (`[data-dialog-autofocus]`) |
| `profile-phone-input` | Editable contact phone input |
| `profile-address-input` | Editable address input |
| `profile-save-btn` | "Guardar cambios" submit button |
| `profile-privacy-obligations` | Ley N. 29733 data retention and obligations section |
| `profile-pending-obligations` | Live pending monetary obligations pill |
| `profile-retention-notice` | Ley N. 29733 retention policy notice text |
| `profile-closure-section` | Debt-guarded account closure request section |
| `profile-closure-success-banner` | Closure request creation confirmation banner |
| `profile-closure-active-banner` | Active in-progress closure request banner |
| `profile-closure-tracking-code` | Generated `SOL-...` closure tracking code badge |
| `profile-closure-blocked-banner` | Pending obligations closure block alert banner |
| `profile-closure-error` | Closure request submission error banner |
| `profile-closure-reason-input` | Closure reason input field |
| `profile-closure-submit-btn` | "Solicitar baja de cuenta" submit button |

### Reusable UI State (`src/app/shared/components/ui-state/ui-state.component.ts`)

Every `<app-ui-state testIdPrefix="<prefix>" />` renders selectors prefixed with `<prefix>`:

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `<prefix>-loading` | Loading spinner card (`role="status"`) |
| `<prefix>-empty` | Empty state guidance card |
| `<prefix>-empty-action` | Optional empty-state action button |
| `<prefix>-error` | Error alert banner (`role="alert"`) |
| `<prefix>-retry-btn` | Error retry button |

Active `testIdPrefix` values across pages:
- Shared: `profile-account`
- Admin: `stores-list`, `admin-affiliations`, `users-list`, `admin-account-requests`, `rate-caps-list`, `audit-list`
- Store Clients & Catalog: `clients-list`, `client-form`, `catalog-list`
- Store Operations: `pos-page`, `pos-clients`, `pos-products`, `simulator-init`, `simulator-result`, `cutoffs-overview`, `cutoffs-list`, `cutoffs-detail`, `account-statement`, `account-purchases`, `collections-init`, `collections-pending`
- Client Portal: `client-account`, `client-account-purchases`, `client-purchases`, `client-payments`

---

## Screen 1: Unified Multi-Profile Login (`/login`)

File: `src/app/features/auth/login-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `login-help-center-btn` | Top-right "Ayuda" modal trigger |
| `login-error-banner` | Authentication error alert banner |
| `login-profile-store` | "Tienda" profile tab (`ADMIN_NEGOCIO`) |
| `login-profile-client` | "Cliente" profile tab (`CLIENTE`) |
| `login-profile-admin` | "Admin." profile tab (`ADMIN_SISTEMA`) |
| `login-identifier-input` | Username or email text input |
| `login-identifier-error` | Required identifier validation message |
| `login-password-input` | Password input |
| `login-toggle-password-btn` | Show/hide password toggle button |
| `login-password-error` | Password policy validation error text |
| `login-remember-checkbox` | "Recordar sesión" checkbox |
| `login-forgot-password-btn` | "¿Olvidaste tu clave?" modal trigger |
| `login-submit-btn` | "Iniciar sesión" submit button |
| `login-rigor-callout` | Financial rigor & legal priority callout card |
| `login-demo-toggle` | Seeded demo accounts drawer toggle |
| `login-demo-panel` | Seeded demo accounts drawer container |
| `demo-fill-<demo.identifier>` | Preset credential autofill button (e.g. `demo-fill-admin@donjose.pe`) |
| `login-public-onboarding` | Public store affiliation and request lookup card |
| `login-affiliate-store-link` | "Afiliar mi tienda" navigation link to `/afiliar-tienda` |
| `login-track-request-btn` | "Consultar solicitud" public tracking modal trigger |
| `recover-modal` | Password recovery native `<dialog>` container |
| `recover-modal-close` | Recovery modal top-right close button |
| `recover-success-banner` | Recovery request confirmation banner |
| `recover-tracking-code` | Generated `SOL-...` recovery tracking code badge |
| `recover-support-channel` | Recovery support channel and contact display |
| `recover-inspect-status-btn` | "Consultar estado de solicitud" quick lookup trigger |
| `recover-error-banner` | Recovery request error banner |
| `recover-identifier-input` | Identifier input inside recovery modal |
| `recover-cancel-btn` | Recovery modal cancel button |
| `recover-submit-btn` | Recovery modal submit button |
| `track-request-dialog` | Public request tracking native `<dialog>` (`AFI-...` / `SOL-...`) |
| `track-request-close-btn` | Tracking dialog top-right close button |
| `track-request-code-input` | Tracking code input inside tracking dialog |
| `track-request-submit-btn` | "Consultar" tracking lookup submit button |
| `track-request-error` | Tracking lookup error alert |
| `track-request-result` | Tracking lookup result summary card |

Contextual help `fieldKey` values: `login-perfil`, `login-identifier`, `login-password`.

### Public Store Affiliation (`/afiliar-tienda`)

File: `src/app/features/auth/store-affiliation-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `affiliation-back-login-link` | "Volver a iniciar sesión" return link to `/login` |
| `affiliation-intro-card` | Public value proposition and prerequisites card |
| `affiliation-form-error` | Store affiliation submission error banner |
| `affiliation-ruc-input` | 11-digit RUC input |
| `affiliation-ruc-error` | RUC inline validation error text |
| `affiliation-category-select` | Store business line selector |
| `affiliation-legal-name-input` | SUNAT legal name input |
| `affiliation-legal-error` | Legal name inline validation error text |
| `affiliation-commercial-name-input` | Commercial store name input |
| `affiliation-commercial-error` | Commercial name inline validation error text |
| `affiliation-address-input` | Store physical address input |
| `affiliation-address-error` | Address inline validation error text |
| `affiliation-owner-name-input` | Owner full name input |
| `affiliation-owner-name-error` | Owner full name inline validation error text |
| `affiliation-owner-dni-input` | 8-digit owner DNI input |
| `affiliation-owner-dni-error` | Owner DNI inline validation error text |
| `affiliation-phone-input` | Contact mobile phone input |
| `affiliation-phone-error` | Contact phone inline validation error text |
| `affiliation-owner-email-input` | Store admin email input |
| `affiliation-owner-email-error` | Store admin email inline validation error text |
| `affiliation-submit-btn` | "Enviar solicitud de afiliación" submit button |
| `affiliation-created-card` | Created affiliation confirmation card |
| `affiliation-tracking-code` | Generated `AFI-...` tracking code badge |
| `affiliation-demo-otp-banner` | Academic demo OTP verification banner |
| `affiliation-demo-otp-code` | Generated 6-digit demo OTP code display |
| `affiliation-fill-demo-otp-btn` | "Completar código" demo OTP autofill button |
| `affiliation-verify-error` | OTP verification error alert |
| `affiliation-verify-code-input` | 6-digit OTP verification input |
| `affiliation-verify-btn` | "Verificar código" OTP submit button |
| `affiliation-new-request-btn` | "Nueva solicitud" reset button |
| `affiliation-verified-banner` | Contact verified (`PENDIENTE_REVISION`) confirmation banner |
| `affiliation-track-input` | Public `AFI-...` tracking code lookup input |
| `affiliation-track-btn` | "Consultar" affiliation status lookup button |
| `affiliation-track-error` | Affiliation status lookup error alert |
| `affiliation-track-result` | Affiliation status lookup result card |
| `affiliation-track-status-badge` | Affiliation status badge (`PENDIENTE_VERIFICACION`, `PENDIENTE_REVISION`, `APROBADA`, `RECHAZADA`) |

---

## Screen 2: System Admin (`/admin/stores`, `/admin/users`, `/admin/rate-caps`, `/admin/audit`)

### Stores (`/admin/stores`)

File: `src/app/features/admin/stores-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `stores-tab-active` | "Activas" KPI tab button |
| `stores-active-count` | Active stores count indicator |
| `stores-tab-inactive` | "De baja" KPI tab button |
| `stores-inactive-count` | Inactive stores count indicator |
| `stores-search-input` | Search input by RUC or business name |
| `stores-action-error` | Status update error alert |
| `stores-list` | Stores cards list container |
| `store-card-<store.ruc>` | Store card container keyed by 11-digit RUC |
| `store-deactivate-btn-<store.ruc>` | Initial "Dar de baja" button |
| `store-confirm-deactivate-<store.ruc>` | Inline "Confirmar baja" button |
| `store-cancel-deactivate-<store.ruc>` | Inline "Cancelar" deactivation button |
| `store-reactivate-btn-<store.ruc>` | "Reactivar" button on inactive store card |
| `store-created-banner` | Store creation success banner with admin email |
| `store-temp-password` | Generated temporary password display |
| `store-copy-password-btn` | Copy temporary password button |
| `store-form-error` | Store creation form error banner |
| `store-ruc-input` | 11-digit RUC input |
| `store-name-input` | Commercial name input |
| `store-line-select` | Business line select |
| `store-address-input` | Store address input |
| `store-phone-input` | Store phone input |
| `store-admin-email-input` | Store administrator email input |
| `store-submit-btn` | "Dar de alta" submit button |
| `admin-affiliations-section` | Public store affiliations review section |
| `admin-affiliations-refresh-btn` | Affiliations list refresh button |
| `admin-affiliation-approved-banner` | Approved affiliation banner with admin email |
| `admin-affiliation-temp-password` | Generated temporary password for approved store admin |
| `admin-affiliations-action-error` | Affiliation review action error alert |
| `admin-affiliations-list` | Affiliation request cards grid container |
| `admin-affiliation-card-<aff.trackingCode>` | Affiliation card keyed by `AFI-...` tracking code |
| `admin-reject-affiliation-<aff.trackingCode>` | "Rechazar" affiliation trigger button |
| `admin-approve-affiliation-<aff.trackingCode>` | "Aprobar" affiliation trigger button |
| `admin-reject-affiliation-dialog` | Affiliation rejection native `<dialog>` |
| `admin-reject-affiliation-reason-input` | Rejection reason text input |
| `admin-reject-affiliation-confirm-btn` | "Confirmar rechazo" submit button |

Contextual help `fieldKey` values: `store-ruc`, `store-name`, `store-line`, `store-address`, `store-phone`, `store-admin-email`.

### Users (`/admin/users`)

File: `src/app/features/admin/users-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `users-search-input` | Search input by name or email |
| `users-role-select` | Role filter dropdown |
| `users-status-select` | Status filter dropdown |
| `users-reset-password-banner` | Password reset confirmation banner |
| `users-temp-password` | Newly generated temporary password display |
| `users-copy-password-btn` | Copy temporary password button |
| `users-action-error` | User action error banner |
| `users-list` | Users grid container |
| `user-card-<user.email>` | User card container keyed by email |
| `user-activate-<user.email>` | "Activar" status action button |
| `user-block-<user.email>` | "Bloquear" status action button |
| `user-reset-password-<user.email>` | "Clave temporal" reset action button |
| `admin-account-requests-section` | Account recovery and closure requests review section |
| `admin-account-requests-refresh-btn` | Account requests refresh button |
| `admin-account-requests-action-error` | Account request action error alert |
| `admin-account-requests-list` | Account request cards grid container |
| `admin-account-request-card-<req.trackingCode>` | Account request card keyed by `SOL-...` tracking code |
| `admin-resolve-rechazada-<req.trackingCode>` | "Rechazar" account request trigger button |
| `admin-resolve-atendida-<req.trackingCode>` | "Marcar atendida" account request trigger button |
| `admin-resolve-request-dialog` | Account request resolution native `<dialog>` |
| `admin-resolve-note-input` | Resolution note input |
| `admin-resolve-confirm-btn` | "Confirmar" resolution submit button |

### BCRP Rate Caps (`/admin/rate-caps`)

File: `src/app/features/admin/rate-caps-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `rate-caps-list` | Rate caps history list container |
| `rate-cap-card-<currency>-<rateKind>` | Rate cap card container (e.g. `rate-cap-card-PEN-COMPENSATORIA`) |
| `rate-cap-created-banner` | Publication success banner |
| `rate-cap-form-error` | Publication form error alert |
| `cap-currency-select` | Currency selector (`PEN` / `USD`) |
| `cap-kind-select` | Rate kind selector (`COMPENSATORIA` / `MORATORIA`) |
| `cap-percent-input` | Annual maximum percentage input |
| `cap-from-input` | Validity start date input |
| `cap-to-input` | Validity end date input |
| `cap-source-input` | Regulatory source text input |
| `cap-submit-btn` | "Guardar tope BCRP" submit button |

Contextual help `fieldKey` values: `cap-currency`, `cap-kind`, `cap-percent`.

### Audit Log (`/admin/audit`)

File: `src/app/features/admin/audit-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `audit-action-input` | Action filter input |
| `audit-entity-input` | Entity filter input |
| `audit-from-input` | Start date filter input |
| `audit-filter-btn` | "Consultar bitácora" filter trigger button |
| `audit-list` | Audit trail entries list container |
| `audit-row-<entry.id>` | Audit entry card keyed by record UUID |

---

## Screen 3: Store Clients (`/store/clients`, `/store/clients/new`, `/store/clients/:id/edit`)

### Clients Portfolio List (`/store/clients`)

File: `src/app/features/store/clients/clients-list-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `clients-new-btn` | "Nuevo cliente" navigation button |
| `clients-search-input` | Search input by DNI, code, or name |
| `clients-filter-<value>` | Health status filter chip (`TODOS`, `AL_DIA`, `CON_ATRASO`, `BLOQUEADO`) |
| `clients-list` | Client cards grid container |
| `client-card-<clientCode>` | Client card container (e.g. `client-card-CLI-001`) |
| `client-badge-<clientCode>` | Client health status badge |
| `client-edit-link-<clientCode>` | "Editar condiciones" navigation link |
| `client-account-link-<clientCode>` | "Estado de cuenta" navigation link |

### Credit Registration / Edit Form (`/store/clients/new`, `/store/clients/:id/edit`)

File: `src/app/features/store/clients/client-form-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `client-form-back-btn` | Back to clients list button |
| `client-created-banner` | New client activation banner |
| `client-temp-password` | Generated client portal temporary password |
| `client-copy-password-btn` | Copy client temporary password button |
| `client-go-list-btn` | "Ver clientes" link inside created banner |
| `client-updated-banner` | Client update confirmation banner |
| `client-form-error` | Form validation or API error alert |
| `client-doc-type-select` | Document type selector (`DNI`, `CE`, `OTRO`) |
| `client-doc-number-input` | Document number input |
| `client-doc-number-error` | Document number inline validation error |
| `client-first-name-input` | First name input |
| `client-first-name-error` | First name inline validation error |
| `client-last-name-input` | Last name input |
| `client-last-name-error` | Last name inline validation error |
| `client-phone-input` | Mobile / WhatsApp input |
| `client-phone-error` | Phone inline validation error |
| `client-address-input` | Address input |
| `client-username-input` | Portal username input |
| `client-username-error` | Portal username inline validation error |
| `client-currency-select` | Credit currency selector (`PEN`, `USD`) |
| `client-limit-input` | Credit limit amount input |
| `client-limit-error` | Credit limit inline validation error |
| `client-max-installments-select` | Max installments selector (`1..12`) |
| `client-comp-type-efectiva` | Compensatory rate type "Efectiva" tab |
| `client-comp-type-nominal` | Compensatory rate type "Nominal" tab |
| `client-comp-period-select` | Compensatory rate reference period selector |
| `client-comp-value-input` | Compensatory rate percentage input |
| `client-comp-value-error` | Compensatory rate inline validation error |
| `client-comp-cap-select` | Compensatory nominal capitalization days selector |
| `client-comp-tem-preview` | Live 360/30 TEM and BCRP validation preview box |
| `client-comp-tem-value` | Live 7-decimal TEM value |
| `client-comp-bcrp-status` | Live compensatory BCRP cap compliance text |
| `client-mora-type-select` | Moratory rate type selector |
| `client-mora-period-select` | Moratory rate period selector |
| `client-mora-cap-select` | Moratory nominal capitalization days selector |
| `client-mora-value-input` | Moratory rate percentage input |
| `client-mora-value-error` | Moratory rate inline validation error |
| `client-mora-bcrp-status` | Live moratory BCRP cap compliance banner |
| `client-cutoff-day-select` | Monthly cutoff day selector (`1..28`) |
| `client-cutoff-time-input` | Monthly cutoff time input |
| `client-payment-day-select` | Monthly payment day selector (`1..28`) |
| `client-law27291-checkbox` | Ley 27291 electronic consent checkbox |
| `client-law27291-error` | Missing Ley 27291 consent error text |
| `client-simulate-btn` | "Simular plan de pagos" navigation button |
| `client-save-btn` | "Guardar y activar crédito" / "Guardar cambios" submit button |

Contextual help `fieldKey` values: `client-dni`, `client-nombres`, `client-phone`, `client-address`, `client-username`, `client-currency`, `client-limit`, `client-max-installments`, `client-comp-period`, `client-comp-value`, `client-comp-cap`, `client-mora-type`, `client-mora-period`, `client-mora-cap`, `client-mora-value`, `client-cutoff-day`, `client-cutoff-time`, `client-payment-day`.

---

## Screen 4: Product & Service Catalog (`/store/catalog`)

File: `src/app/features/store/catalog/catalog-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `catalog-search-input` | Search input by code, description, or brand |
| `catalog-cat-Todos` | "Todos" category filter chip |
| `catalog-cat-<category>` | Category filter chip (`Abarrotes`, `Lácteos`, `Bebidas`, `Limpieza`, `Panadería`, `Otros`) |
| `catalog-show-inactive-checkbox` | "Ver de baja" checkbox |
| `catalog-action-error` | Status toggle error banner |
| `catalog-list` | Catalog product cards container |
| `catalog-card-<product.code>` | Product card keyed by product code (e.g. `catalog-card-ABA-001`) |
| `catalog-edit-btn-<product.code>` | "Editar" button on product card |
| `catalog-toggle-status-btn-<product.code>` | "Dar de baja" / "Reactivar" button |
| `catalog-scope-note` | No-stock / no-tax scope explanatory note |
| `catalog-cancel-edit-btn` | Cancel edit mode button |
| `catalog-form-success` | Save product confirmation banner |
| `catalog-form-error` | Product form error alert |
| `catalog-code-input` | Product code input |
| `catalog-unit-select` | Unit of measure selector |
| `catalog-description-input` | Product description input |
| `catalog-category-select` | Product category selector |
| `catalog-brand-input` | Brand input |
| `catalog-provider-input` | Provider input |
| `catalog-cash-input` | Cash price input |
| `catalog-credit-input` | Credit list price input |
| `catalog-single-pay-checkbox` | "Pago único a fin de mes" modality checkbox |
| `catalog-installments-checkbox` | "En cuotas (meses)" checkbox |
| `catalog-stock-search-btn` | "Buscar foto de stock" curated photo search trigger |
| `catalog-stock-results` | Curated stock photo suggestions grid container |
| `catalog-stock-option-<idx>` | Selectable stock photo suggestion card (`0..N`) |
| `catalog-image-preview` | Selected stock photo or uploaded file preview thumbnail |
| `catalog-image-input` | JPG/PNG file upload input (`<= 2 MB`) |
| `catalog-submit-btn` | "Guardar producto" submit button |

Contextual help `fieldKey` values: `catalog-code`, `catalog-unit`, `catalog-description`, `catalog-brand`, `catalog-provider`, `catalog-cash`, `catalog-credit`, `catalog-modality`, `catalog-image`.

---

## Screen 5: Point of Sale (`/store/pos`)

File: `src/app/features/store/pos/pos-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `pos-fixed-clock-badge` | Operational fixed clock badge (`Fecha operativa: DD/MM/YYYY`) |
| `pos-online-badge` | Top-right reactive connectivity badge ("En linea" / "Sin conexion") |
| `pos-client-select` | Client selector dropdown (name + document) |
| `pos-client-limit` | Client credit limit KPI value |
| `pos-client-debt` | Client current debt KPI value |
| `pos-client-available` | Client available credit KPI value |
| `pos-client-conditions` | Client conditions summary line (cutoff, payment day, TEA, max term) |
| `pos-client-blocked-alert` | Blocked/inactive client alert banner |
| `pos-product-search-input` | Product search input by name, brand, or code |
| `pos-cat-<category>` | Category filter chip (`pos-cat-Todos`, `pos-cat-Abarrotes`, `pos-cat-Lácteos`, `pos-cat-Limpieza`, `pos-cat-Bebidas`, etc.) |
| `pos-product-list` | Active catalog cards list container |
| `pos-product-card-<product.code>` | Active catalog card keyed by product code |
| `pos-add-product-<product.code>` | Add (`+`) product button (`>=44x44px`) |
| `pos-cart-panel` | "Compra actual" cart panel container |
| `pos-cart-count` | Cart item count indicator |
| `pos-cart-empty` | Empty cart state box |
| `pos-cart-items` | Cart line items container |
| `pos-cart-item-<product.code>` | Cart row for a product |
| `pos-cart-dec-<product.code>` | Decrease quantity (`-`) button |
| `pos-cart-qty-input-<product.code>` | Editable decimal/integer cart quantity input |
| `pos-cart-qty-<product.code>` | Screen-reader / numeric quantity value readout |
| `pos-cart-inc-<product.code>` | Increase quantity (`+`) button |
| `pos-cart-remove-<product.code>` | Remove item button |
| `pos-cutoff-notice` | Billing cut-off cycle notice box |
| `pos-modality-conflict-alert` | Alert banner preventing checkout on mixed exclusive-modality carts |
| `pos-modality-single` | "Pago único" selectable modality card |
| `pos-modality-installments` | "En cuotas" selectable modality card |
| `pos-single-pay-disabled-note` | Explanation when single payment is disabled (`!allowsSinglePayment`) |
| `pos-modality-disabled-note` | Explanation when installments are disabled (`!allowsInstallments` or max 1 month) |
| `pos-installments-select` | Number of installments dropdown (`2..maxInstallments`) |
| `pos-view-schedule-btn` | "Ver cronograma" link to Simulator |
| `pos-grace-toggle` | Zero-grace toggle (`Aplicar periodo de gracia hasta pago del ciclo`) |
| `pos-cart-total` | Total credit amount |
| `pos-validation-ok` | Instant credit approval banner showing `Nuevo disponible` |
| `pos-validation-rejected` | Instant credit rejection banner showing exact `Excedente` |
| `pos-purchase-error` | Purchase API error banner |
| `pos-offline-queued-banner` | Offline-queued sale confirmation banner |
| `pos-offline-synced-banner` | Auto-synced offline purchase confirmation banner (`Ticket REC-... confirmado`) |
| `pos-purchase-success` | Purchase registered confirmation banner (`ticketCode`, `newAvailableCredit`) |
| `pos-go-account-btn` | "Ver estado de cuenta" link inside confirmation banner |
| `pos-submit-btn` | "Registrar compra a crédito" submit button |
| `pos-cancel-btn` | "Cancelar" sale reset button |
| `pos-mobile-cart-bar` | Mobile sticky floating cart summary bar (`<1024px` when cart non-empty) |
| `pos-mobile-jump-cart-btn` | Mobile "Ver compra (N)" jump-to-cart button |

Contextual help `fieldKey` values: `pos-client`, `pos-product-search`, `pos-modality`, `pos-installments`.

---

## Screen 6: French-Method Installment Simulator (`/store/simulator`)

File: `src/app/features/store/simulator/simulator-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `simulator-back-btn` | Back navigation button |
| `simulator-client-select` | Client or `CUSTOM` parameter selector |
| `simulator-condition-summary` | Summary line showing active TEA, cutoff day, and payment day |
| `simulator-custom-params` | Custom/override condition parameters card |
| `simulator-reset-client-cond-btn` | "Usar guardadas" button to revert Screen 3 overrides |
| `simulator-rate-type-select` | Custom rate type selector (`EFECTIVA` / `NOMINAL`) |
| `simulator-rate-period-select` | Custom rate period selector |
| `simulator-rate-percent-input` | Custom rate percentage input |
| `simulator-cutoff-day-select` | Custom cutoff day selector (`1..28`) |
| `simulator-payment-day-select` | Custom payment day selector (`1..28`) |
| `simulator-amount-input` | Principal amount input |
| `simulator-installments-select` | Number of installments selector (`2..N`) |
| `simulator-date-input` | Purchase `datetime-local` input |
| `simulator-cycle-hint` | Dynamic before/after cutoff cycle hint |
| `simulator-grace-toggle` | Zero-grace toggle (`Aplicar dias de gracia del ciclo`) |
| `simulator-calculate-btn` | "Calcular cronograma" trigger button |
| `simulator-calculated-card` | "Valores calculados" KPI summary card |
| `simulator-first-payment` | First payment due date value |
| `simulator-grace-days` | Total grace days count |
| `simulator-tem` | 7-decimal equivalent TEM percentage |
| `simulator-capitalized-principal` | Capitalized principal `P'` after grace |
| `simulator-constant-installment` | Constant French installment `R` value |
| `simulator-formula-box` | Formula summary card (`P' = ...`) |
| `simulator-offline-badge` | Banner indicating schedule was computed locally by offline 360/30 engine |
| `simulator-schedule-list` | Schedule container (`Cronograma`) |
| `simulator-grace-row` | Warm cream `#FEFCE8` grace period row |
| `simulator-installment-row-<period>` | Individual installment schedule row (e.g. `simulator-installment-row-1`) |
| `simulator-total-summary` | Footer total payable and total interest summary |
| `simulator-credit-warning` | Warning banner when amount exceeds client available credit |
| `simulator-confirm-pos-btn` | "Confirmar compra en N cuotas" button returning to POS |
| `simulator-back-client-btn` | "Volver a ficha del cliente" return button |

Contextual help `fieldKey` values: `sim-client`, `sim-amount`, `sim-installments`, `sim-date`.

---

## Screen 7: Monthly Cutoff Lists (`/store/cutoffs`)

File: `src/app/features/store/cutoffs/cutoffs-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `cutoffs-cycle-select` | Billing cycle dropdown (`availableCycles`) |
| `cutoffs-generate-btn` | Dynamic selected-cycle cutoff trigger button ("Actualizar corte del ..." / "Generar listas del corte") |
| `cutoffs-generate-banner` | Cutoff generation success feedback banner |
| `cutoffs-generate-error` | Cutoff generation error alert |
| `cutoffs-count` | Generated cutoff lists count KPI |
| `cutoffs-total-receivable` | Total receivable monetary KPI |
| `cutoffs-client-list` | Client cutoff rows container |
| `cutoff-row-<clientCode>` | Selectable client cutoff row (e.g. `cutoff-row-CLI-001`) |
| `cutoff-detail-card` | Selected cutoff detail statement card |
| `cutoff-detail-status` | Cutoff status badge (`GENERADO`, `VENCIDO`, `PAGADO`) |
| `cutoff-detail-client` | Client full name in detail header |
| `cutoff-detail-rates` | Cutoff date, due date, TEA, and mora TEA metadata line |
| `cutoff-detail-items` | Chronological cutoff items container |
| `cutoff-item-<ticketCode>` | Individual item card inside cutoff detail |
| `cutoff-detail-mora` | Dashed "Intereses por mora" separated line item |
| `cutoff-detail-total` | Total payable amount |
| `cutoffs-pdf-btn` | "Descargar PDF" export button |
| `cutoffs-whatsapp-btn` | "Enviar WhatsApp" external `wa.me` link |

Contextual help `fieldKey` values: `cutoffs-cycle`.

---

## Screen 8: Client Account Statement (`/store/accounts`, `/store/accounts/:clientId`)

File: `src/app/features/store/accounts/account-statement-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `account-client-select` | Top client selector dropdown |
| `account-client-name` | Selected client full name heading |
| `account-health-badge` | Health/overdue badge (`Al día`, `Con atraso · N días`, `Bloqueado`) |
| `account-view-store` | "Vista comercio" mode tab |
| `account-view-client` | "Vista cliente" mode tab |
| `account-total-due` | `TOTAL A PAGAR HOY` hero monetary figure |
| `account-credit-line` | Approved credit line card value |
| `account-available-credit` | Available credit card value |
| `account-imputation-card` | Legal Art. 1257 C.C. breakdown card |
| `account-imputation-mora` | Moratory interest portion |
| `account-imputation-comp` | Compensatory interest portion |
| `account-imputation-capital` | Principal capital portion |
| `account-imputation-total` | Total breakdown sum |
| `account-payments-history` | Client recorded payments card |
| `account-purchases-list` | Chronological credit purchases container |
| `account-purchase-<ticketCode>` | Purchase card keyed by ticket code |
| `account-toggle-schedule-<ticketCode>` | Expand/collapse installment schedule toggle |
| `account-schedule-<ticketCode>` | Expanded installment schedule rows container |
| `account-payment-card` | Inline "Registrar pago" card |
| `account-pay-success` | Inline full payment confirmation banner |
| `account-pay-error` | Inline payment validation/API error alert |
| `account-pay-amount-input` | Locked readonly total due amount input |
| `account-pay-method-select` | Payment method dropdown (`EFECTIVO`, `YAPE_PLIN`, `POS`) |
| `account-pay-operation-input` | Conditional operation number input (`YAPE_PLIN`, `POS`) |
| `account-pay-submit-btn` | "Confirmar pago total" submit button |
| `account-pdf-btn` | "PDF" export button |
| `account-whatsapp-btn` | "WhatsApp" click-to-chat link |
| `account-client-preview` | Counter-facing "Vista cliente" preview container |

Contextual help `fieldKey` values: `account-client`, `account-imputation`, `account-pay-amount`, `account-pay-method`.

---

## Screen 9: Collections & Legal Allocation (`/store/collections`)

File: `src/app/features/store/collections/collections-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `collections-fixed-clock-badge` | Operational fixed clock badge (`Fecha operativa: DD/MM/YYYY`) |
| `collections-cashbox-badge` | Top-right "Caja abierta" badge |
| `collections-receipt-card` | Emitted official printable payment receipt card |
| `collections-receipt-whatsapp-btn` | Receipt "Enviar por WhatsApp" link |
| `collections-receipt-print-btn` | Receipt "Imprimir ticket" button |
| `collections-next-client-btn` | "Siguiente cobranza" reset button |
| `collections-search-input` | Client search input by DNI or name |
| `collections-client-select` | Filtered client dropdown |
| `collections-summary-card` | Oldest unpaid cutoff summary card |
| `collections-total-due` | `TOTAL A PAGAR HOY` hero value |
| `collections-amount-input` | Locked non-editable total collection input (`readonly`) |
| `collections-method-EFECTIVO` | "Efectivo" segmented tender tab |
| `collections-method-YAPE_PLIN` | "Yape / Plin" segmented tender tab |
| `collections-method-POS` | "POS" segmented tender tab |
| `collections-operation-input` | Conditional `N.º de operación` input (`YAPE_PLIN`, `POS`) |
| `collections-imputation-card` | Art. 1257 C.C. allocation card |
| `collections-bar-mora` | Proportional amber bar (`1. Interés moratorio`) |
| `collections-bar-comp` | Proportional blue bar (`2. Interés compensatorio`) |
| `collections-bar-capital` | Proportional emerald bar (`3. Capital`) |
| `collections-projected-available` | Projected available credit after payment |
| `collections-submit-error` | Payment submission validation or server error banner |
| `collections-submit-btn` | "Registrar cobro y emitir comprobante" submit button |
| `collections-whatsapp-btn` | Pending reminder "Enviar por WhatsApp" link |
| `collections-print-btn` | "Imprimir ticket" button |

Contextual help `fieldKey` values: `col-client`, `col-amount`, `col-method`, `col-op-number`.

---

## Screen 10: Client Portal (`/client/account`, `/client/purchases`, `/client/payments`)

### Mi Cuenta (`/client/account`)

File: `src/app/features/client/client-account-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `client-store-label` | Store name subtitle (`Tu cuenta en ...`) |
| `client-greeting` | Personalized greeting (`Hola, <Nombre>`) |
| `client-due-today-card` | Warm cream `#FEFCE8` "Debes pagar hoy" hero card |
| `client-total-due` | Total payable today hero amount |
| `client-available-card` | Available credit card |
| `client-available-credit` | Available credit numeric figure |
| `client-purchases-summary` | Purchases summary section card |
| `client-view-purchases-link` | "Ver todas" link to `/client/purchases` |
| `client-summary-purchase-<ticketCode>` | Summary purchase row keyed by ticket code |
| `client-download-pdf-btn` | "Descargar mi estado de cuenta (PDF)" button |
| `client-conditions-card` | "Mis condiciones" card |
| `client-cond-tea` | Contracted compensatory TEA display |
| `client-cond-mora` | Contracted moratory TEA display |
| `client-cond-cutoff` | Monthly cutoff day and time display |
| `client-cond-payment` | Monthly payment day display |
| `client-cond-limit` | Approved credit line display |
| `client-cond-term` | Maximum installment term display |

Contextual help `fieldKey` values: `client-due-today`, `client-available-credit`, `client-conditions`.

### Mis Compras (`/client/purchases`)

File: `src/app/features/client/client-purchases-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `client-purchases-filter-<value>` | Modality filter chip (`TODAS`, `CUOTAS`, `PAGO_UNICO`) |
| `client-purchases-offline-empty-cache` | Offline empty-cache error state wrapper |
| `client-purchases-list` | Client purchases container |
| `client-purchase-card-<ticketCode>` | Purchase card keyed by ticket code |
| `client-purchase-expand-<ticketCode>` | Expand/collapse installment schedule toggle |
| `client-purchase-schedule-<ticketCode>` | Expanded schedule rows container |

Contextual help `fieldKey` value: `client-purchases-info`.

### Mis Pagos (`/client/payments`)

File: `src/app/features/client/client-payments-page.component.ts`

| `data-testid` | Element / Purpose |
| :--- | :--- |
| `client-payments-list` | Client payments list container |
| `client-payments-offline-empty-cache` | Offline empty-cache error state wrapper |
| `client-payment-card-<paymentId>` | Payment card keyed by payment UUID |
| `client-payment-receipt-btn-<paymentId>` | "Ver comprobante" modal button |
| `client-payment-receipt-modal` | Printable receipt native `<dialog>` container |
| `client-payment-close-btn` | Top-right receipt modal close button |
| `client-payment-print-btn` | "Imprimir" receipt button |
| `client-payment-footer-close-btn` | Footer "Cerrar" receipt modal button |

Contextual help `fieldKey` value: `client-payments-info`.

## Screen 12: Presenter Console (`/demo`)

Used on the presenter's second screen; drives the app tabs through the `credi-demo` BroadcastChannel.

| data-testid | Element |
|---|---|
| `demo-server-pill`, `demo-wake-btn` | Server status and wake button |
| `demo-system-date`, `demo-system-time`, `demo-system-clock` | System date and time from `/api/demo/status` |
| `demo-key-btn`, `demo-key-dialog`, `demo-key-input`, `demo-key-save`, `demo-key-cancel`, `demo-key-remove`, `demo-key-message` | Demo key dialog |
| `demo-list-btn`, `demo-list-panel`, `demo-list-close`, `demo-progress`, `demo-progress-text` | Step list and progress |
| `demo-step-card`, `demo-step-counter`, `demo-step-title`, `demo-step-section`, `demo-step-window`, `demo-step-route`, `demo-step-minutes`, `demo-step-optional`, `demo-step-mutates`, `demo-covers` | Current step |
| `demo-step-login`, `demo-login-user`, `demo-login-password`, `demo-copy-user`, `demo-copy-password` | Step login credentials |
| `demo-actions`, `demo-action-<i>`, `demo-current-action`, `demo-fields`, `demo-field-<j>`, `demo-press` | Actions, fields to load and button to press |
| `demo-autofill-status`, `demo-autofill-manual`, `demo-visible-tab`, `demo-repeat-action-btn`, `demo-repeat-action-inline` | Autofill result, manual fallback, visible app tab, re-run action |
| `demo-say`, `demo-action-say`, `demo-show`, `demo-if-asked`, `demo-qa-<i>` | DECIR, MOSTRAR and "Si preguntan" |
| `demo-glossary`, `demo-glossary-search`, `demo-glossary-results`, `demo-glossary-empty` | Glossary search |
| `demo-prev-btn`, `demo-next-btn`, `demo-repeat-btn`, `demo-reset-btn`, `demo-timer` | Bottom bar |
| `demo-confirm-dialog`, `demo-confirm-message`, `demo-confirm-accept`, `demo-confirm-cancel`, `demo-restoring`, `demo-restore-hint`, `demo-toast` | Restore confirmation and feedback |
| `demo-full-script`, `demo-view-toggle`, `demo-print-btn`, `demo-status-line`, `demo-header`, `demo-empty` | Full script view, print and layout |

Clients form: `client-rates-section` wraps "Tasas pactadas" (autofill scroll target).
