/**
 * Supported user roles across the Credi multi-tenant platform.
 */
export type UserRole = 'ADMIN_SISTEMA' | 'ADMIN_NEGOCIO' | 'CLIENTE';

/**
 * Login screen profile selector values expected by POST /api/auth/login.
 */
export type LoginProfileKey = 'TIENDA' | 'CLIENTE' | 'ADMIN';

/**
 * Supported commercial currencies under Peruvian retail credit rules.
 */
export type CurrencyCode = 'PEN' | 'USD';

/**
 * Financial rate nature under SBS and BCRP rules.
 */
export type RateType = 'EFECTIVA' | 'NOMINAL';

/**
 * Reference period of an effective or nominal interest rate.
 */
export type RatePeriod = 'ANUAL' | 'SEMESTRAL' | 'TRIMESTRAL' | 'MENSUAL' | 'QUINCENAL' | 'DIARIA';

/**
 * Regulatory category for BCRP interest rate caps.
 */
export type RateKind = 'COMPENSATORIA' | 'MORATORIA';

/**
 * Lifecycle status of a store tenant.
 */
export type StoreStatus = 'ACTIVA' | 'INACTIVA';

/**
 * Account status for platform users.
 */
export type UserStatus = 'ACTIVO' | 'BLOQUEADO' | 'INACTIVO';

/**
 * Credit standing status of a store client.
 */
export type ClientStatus = 'ACTIVO' | 'BLOQUEADO' | 'INACTIVO';

/**
 * Portfolio payment health indicator displayed in store screens.
 */
export type ClientHealthStatus = 'AL_DIA' | 'CON_ATRASO' | 'BLOQUEADO';

/**
 * Identity document classification supported in Peru.
 */
export type DocumentType = 'DNI' | 'CE' | 'OTRO';

/**
 * Logical availability status for catalog products and services.
 */
export type ProductStatus = 'ACTIVO' | 'AGOTADO' | 'BAJA';

/**
 * Credit financing modality chosen at point of sale.
 */
export type PaymentModality = 'PAGO_UNICO' | 'CUOTAS';

/**
 * Supported collection tenders.
 */
export type PaymentMethod = 'EFECTIVO' | 'YAPE_PLIN' | 'POS';

/**
 * Billing cycle cutoff status.
 */
export type CutoffStatus = 'GENERADO' | 'VENCIDO' | 'PAGADO';

/**
 * Target entity type eligible for early settlement at the store cash desk.
 */
export type EarlySettlementTargetType = 'COMPRA' | 'CORTE';

/**
 * Individual installment status within a French amortization schedule.
 */
export type InstallmentStatus = 'PENDIENTE' | 'EXIGIBLE' | 'PAGADA';

/**
 * Standard error response returned by Spring Boot GlobalExceptionHandler.
 */
export interface ApiErrorPayload {
  timestamp?: string;
  status: number;
  error?: string;
  message: string;
  path?: string;
  fieldErrors?: Record<string, string>;
}

/**
 * Operational clock and service readiness payload returned by GET /api/health.
 */
export interface HealthStatusResponse {
  status: string;
  serverTime?: string;
  operationalDate?: string;
  fixedClock?: boolean;
}

/**
 * Authenticated user session payload returned by /api/auth/login and /api/auth/me.
 */
export interface AuthSessionResponse {
  token: string;
  userId: string;
  role: UserRole;
  displayName: string;
  email: string;
  storeId: string | null;
  storeName: string | null;
  clientId: string | null;
  clientCode: string | null;
  mustChangePassword?: boolean;
}

/**
 * Normalized authenticated user profile stored in AuthService signals.
 */
export interface UserProfile {
  id: string;
  role: UserRole;
  storeId: string | null;
  storeName: string | null;
  clientId: string | null;
  clientCode: string | null;
  email: string;
  fullName: string;
  mustChangePassword?: boolean;
}

/**
 * Request body sent to POST /api/auth/login.
 */
export interface LoginRequest {
  profile: LoginProfileKey;
  identifier: string;
  password: string;
  rememberMe: boolean;
}

/**
 * Request payload for POST /api/auth/recover-request.
 */
export interface RecoverPasswordRequest {
  identifier: string;
}

/**
 * Response returned by POST /api/auth/recover-request.
 */
export interface RecoverPasswordResponse {
  message: string;
  supportNote?: string;
}

/**
 * Store record summary displayed in the System Admin stores screen.
 */
export interface StoreSummary {
  id: string;
  ruc: string;
  businessName: string;
  commercialName: string;
  businessLine: string;
  address: string;
  phone: string;
  adminEmail: string | null;
  status: StoreStatus;
  deactivatedAt: string | null;
  createdAt: string;
}

/**
 * Tabbed store list response including real active and inactive counts.
 */
export interface StoreListResponse {
  items: StoreSummary[];
  activeCount: number;
  inactiveCount: number;
}

/**
 * Request payload for creating a new store tenant and its store administrator.
 */
export interface CreateStoreRequest {
  ruc: string;
  businessName: string;
  commercialName: string;
  businessLine: string;
  address: string;
  phone: string;
  adminEmail: string;
  adminFullName?: string;
}

/**
 * Response returned after creating a store, including the one-time temporary password.
 */
export interface CreateStoreResponse {
  store: StoreSummary;
  adminUser: AdminUserSummary;
  temporaryPassword: string;
}

/**
 * Platform user summary managed by System Admin.
 */
export interface AdminUserSummary {
  id: string;
  role: UserRole;
  storeId: string | null;
  storeName: string | null;
  email: string;
  fullName: string;
  status: UserStatus;
  createdAt: string;
}

/**
 * Response returned when resetting a user password to a generated temporary value.
 */
export interface ResetPasswordResponse {
  temporaryPassword: string;
}

/**
 * BCRP interest rate cap record stored in parametro_tasa (decimal fractions, e.g. 1.1468 = 114.68%).
 */
export interface RateCap {
  id: string;
  currency: CurrencyCode;
  rateKind: RateKind;
  maxRateDecimal: number;
  validFrom: string;
  validTo: string | null;
  source: string;
}

/**
 * Active BCRP ceilings for a currency returned by GET /api/rate-caps/active.
 */
export interface ActiveRateCapSummary {
  currency: CurrencyCode;
  compensatoriaMaxTea: number;
  moratoriaMaxTea: number;
  vigenteDesde: string;
  fuente: string;
}

/**
 * Request payload to register a new BCRP rate cap version.
 */
export interface CreateRateCapRequest {
  currency: CurrencyCode;
  rateKind: RateKind;
  maxRateDecimal: number;
  validFrom: string;
  validTo: string | null;
  source: string;
}

/**
 * Audit trail record returned by /api/admin/audit.
 */
export interface AuditLogEntry {
  id: string;
  userId: string | null;
  userEmail: string | null;
  storeId: string | null;
  storeName: string | null;
  timestamp: string;
  action: string;
  entity: string;
  recordId: string | null;
  detail: Record<string, unknown> | null;
}

/**
 * Catalog product or service belonging to a store tenant.
 */
export interface ProductItem {
  id: string;
  storeId: string;
  code: string;
  description: string;
  brand: string | null;
  provider: string | null;
  category: string;
  unitOfMeasure: string;
  imageUrl: string | null;
  cashPrice: number;
  creditPrice: number;
  allowsSinglePayment: boolean;
  allowsInstallments: boolean;
  status: ProductStatus;
}

/**
 * Request payload to create or update a catalog product.
 */
export interface SaveProductRequest {
  code: string;
  description: string;
  brand: string | null;
  provider: string | null;
  category: string;
  unitOfMeasure: string;
  cashPrice: number;
  creditPrice: number;
  allowsSinglePayment: boolean;
  allowsInstallments: boolean;
  imageUrl?: string | null;
}

/**
 * Curated stock photograph suggestion returned by GET /api/store/products/stock-images.
 */
export interface StockImageSuggestion {
  id: string;
  label: string;
  category: string;
  imageUrl: string;
  source: string;
}

/**
 * Request payload for POST /api/auth/change-password.
 */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

/**
 * Response payload returned by POST /api/auth/change-password.
 */
export interface ChangePasswordResponse {
  message: string;
}

/**
 * Credit condition snapshot configured for a client.
 * Rates are exchanged as decimal fractions (e.g. 0.185 = 18.50% TEA).
 */
export interface CreditCondition {
  id?: string;
  currency: CurrencyCode;
  creditLimit: number;
  maxInstallments: number;
  cutoffDay: number;
  cutoffTime: string;
  paymentDay: number;
  compRateType: RateType;
  compRatePeriod: RatePeriod;
  compRateDecimal: number;
  compCapDays: number | null;
  compMonthlyEffectiveRateDecimal?: number;
  compAnnualEffectiveRateDecimal?: number;
  moraRateType: RateType;
  moraRatePeriod: RatePeriod;
  moraRateDecimal: number;
  moraCapDays: number | null;
  moraAnnualEffectiveRateDecimal?: number;
  acceptsLaw27291: boolean;
  validFrom?: string;
}

/**
 * Client summary entry for list, POS, and collection search views.
 */
export interface ClientSummary {
  id: string;
  clientCode: string;
  documentType: DocumentType;
  documentNumber: string;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  address: string | null;
  username: string;
  status: ClientStatus;
  healthStatus: ClientHealthStatus;
  currency: CurrencyCode;
  creditLimit: number;
  currentDebt: number;
  availableCredit: number;
  overdueDays: number;
  cutoffDay: number;
  paymentDay: number;
  maxInstallments: number;
  compAnnualEffectiveRateDecimal: number;
  temEquivalente?: number;
  totalDueToday?: number;
}

/**
 * Detailed client record including full active credit condition.
 */
export interface ClientDetail extends ClientSummary {
  storeId: string;
  storeName: string;
  creditCondition: CreditCondition;
}

/**
 * Request payload for creating a client and initial credit conditions.
 */
export interface CreateClientRequest {
  documentType: DocumentType;
  documentNumber: string;
  firstName: string;
  lastName: string;
  phone: string;
  address: string | null;
  username: string;
  creditCondition: CreditCondition;
}

/**
 * Response returned when creating a client with portal access.
 */
export interface CreateClientResponse {
  client: ClientDetail;
  temporaryPassword: string;
}

/**
 * Request payload to update a client's profile and credit conditions.
 */
export interface UpdateClientRequest {
  firstName: string;
  lastName: string;
  phone: string;
  address: string | null;
  creditCondition: CreditCondition;
}

/**
 * Rate override input when simulating before saving a client record.
 */
export interface OverrideRateInput {
  tipo: RateType;
  periodo: RatePeriod;
  tasa: number;
  capitalizacionDias: number | null;
}

/**
 * Request payload for POST /api/store/simulations/installments.
 */
export interface InstallmentSimulationRequest {
  clientId?: string;
  amount: number;
  installments: number;
  purchaseDateTime?: string;
  applyGracePeriod?: boolean;
  overrideRate?: OverrideRateInput;
  cutoffDay?: number;
  cutoffTime?: string;
  paymentDay?: number;
}

/**
 * Single row in a French-method amortization schedule (including grace period row).
 */
export interface InstallmentScheduleItem {
  period: number;
  dueDate: string;
  isGrace: boolean;
  interest: number;
  amortization: number;
  payment: number;
  balance: number;
  status?: InstallmentStatus;
}

/**
 * Full French-method installment simulation output.
 */
export interface InstallmentSimulationResponse {
  currency?: CurrencyCode;
  firstPaymentDate: string;
  cutOffDateTime: string;
  graceDays: number;
  tem: number;
  tcea?: number;
  displayRates?: { tea: string; tem: string; tcea: string };
  capitalizedPrincipal: number;
  constantInstallment: number;
  totalPayable: number;
  totalInterest: number;
  formulaSummary: string;
  schedule: InstallmentScheduleItem[];
}

/**
 * Line item submitted when registering a credit purchase.
 */
export interface PurchaseCartItemRequest {
  productId: string;
  quantity: number;
}

/**
 * Request payload for POST /api/store/purchases.
 */
export interface CreatePurchaseRequest {
  clientId: string;
  modality: PaymentModality;
  installments: number;
  purchaseDateTime?: string;
  applyGracePeriod?: boolean;
  offlineSync?: boolean;
  items: PurchaseCartItemRequest[];
}

/**
 * Purchase line item returned from the API.
 */
export interface PurchaseDetailLine {
  lineNumber: number;
  productId: string;
  productCode: string;
  description: string;
  quantity: number;
  unitCreditPrice: number;
  subtotal: number;
}

/**
 * Registered credit purchase returned by POS or purchase history endpoints.
 */
export interface PurchaseRecord {
  id: string;
  ticketCode: string;
  summaryDescription: string;
  purchaseDateTime: string;
  currency: CurrencyCode;
  modality: PaymentModality;
  installments: number;
  totalCredit: number;
  status: string;
  firstPaymentDate: string;
  constantInstallment: number | null;
  graceDays: number | null;
  newAvailableCredit: number;
  details: PurchaseDetailLine[];
  schedule: InstallmentScheduleItem[];
}

/**
 * Client cutoff entry shown in the Cutoffs overview list.
 */
export interface CutoffClientEntry {
  cutoffId: string | null;
  clientId: string;
  clientCode: string;
  clientName: string;
  healthStatus: ClientHealthStatus;
  dueDate: string;
  totalDue: number;
  status: CutoffStatus | 'BLOQUEADO';
}

/**
 * Store cutoff cycle overview returned by GET /api/store/cutoffs.
 */
export interface CutoffOverview {
  cycleDateTime: string;
  paymentDueDate: string;
  availableCycles: string[];
  generatedListsCount: number;
  totalReceivable: number;
  currency: CurrencyCode;
  clients: CutoffClientEntry[];
}

/**
 * Individual line item inside a client's cutoff statement.
 */
export interface CutoffLineItem {
  purchaseDate: string;
  ticketCode: string;
  description: string;
  modalityLabel: string;
  principal: number;
  interest: number;
  total: number;
  elapsedDays: number | null;
}

/**
 * Detailed cutoff statement for a specific client.
 */
export interface CutoffDetail {
  cutoffId: string;
  storeName: string;
  clientId: string;
  clientCode: string;
  clientName: string;
  clientPhone: string;
  currency: CurrencyCode;
  cutoffDateTime: string;
  paymentDueDate: string;
  compAnnualRateDecimal: number;
  moraAnnualRateDecimal: number;
  items: CutoffLineItem[];
  overdueCompensatoryInterest?: number;
  lateFeeInterest: number;
  totalPayable: number;
  status: CutoffStatus;
}

/**
 * Purchase summary row shown inside Account Statement and Client Portal views.
 */
export interface AccountPurchaseItem {
  id: string;
  ticketCode: string;
  purchaseDate: string;
  summaryDescription: string;
  modality: PaymentModality;
  totalCredit: number;
  installments: number;
  constantInstallment: number | null;
  singlePaymentTotalWithInterest: number | null;
  singlePaymentDueDate: string | null;
  nextDueDate: string | null;
  overdueInstallmentNumber: number | null;
  statusLabel: string;
  schedule: InstallmentScheduleItem[];
}

/**
 * Legal Art. 1257 C.C. waterfall breakdown of amounts due or paid.
 */
export interface PaymentAllocationBreakdown {
  mora: number;
  interesCompensatorio: number;
  capital: number;
  total: number;
}

/**
 * Full Account Statement response returned by GET /api/store/clients/:id/statement.
 */
export interface AccountStatement {
  client: ClientSummary;
  storeName: string;
  queryDate: string;
  overdueDays: number;
  cutOffDateTime: string | null;
  paymentDueDate: string | null;
  statusBadge: string;
  totalDueToday: number;
  statementBaseTotal: number;
  imputationBreakdown: PaymentAllocationBreakdown;
  creditLine: number;
  totalDebt: number;
  availableCredit: number;
  oldestUnpaidCutOffId: string | null;
  activeCondition: CreditCondition;
  purchases: AccountPurchaseItem[];
  payments: ClientPaymentRecord[];
  upcomingCutoffsTotal?: number;
  nextUpcomingDueDate?: string | null;
  projectedUpcomingTotal?: number;
  projectedUpcomingDueDate?: string | null;
  projectedUpcomingItemCount?: number;
  purchasesPage?: number;
  purchasesSize?: number;
  purchasesTotalElements?: number;
  purchasesTotalPages?: number;
}

/**
 * Individual billed purchase or installment line inside a pending collection summary.
 */
export interface CollectionItemDetail {
  ticketCode: string;
  description: string;
  itemType: string;
  purchaseDate: string;
  dueDate: string;
  originalDays: number;
  overdueDays: number;
  capital: number;
  originalCompensatory: number;
  overdueCompensatory: number;
  totalDue: number;
}

/**
 * Unbilled purchase or upcoming cutoff eligible for early settlement at actual elapsed days.
 */
export interface EarlySettlementOption {
  targetType: EarlySettlementTargetType;
  targetId: string;
  ticketCode: string;
  description: string;
  purchaseDate: string;
  scheduledDueDate: string;
  elapsedDays: number;
  scheduledDays: number;
  capital: number;
  accruedInterest: number;
  scheduledInterest: number;
  savings: number;
  totalToPayToday: number;
}

/**
 * Collection summary returned for a client's oldest unpaid cutoff.
 */
export interface CollectionPendingSummary {
  cutOffId: string | null;
  clientId: string;
  clientCode: string;
  clientName: string;
  documentNumber: string;
  clientPhone: string;
  currency: CurrencyCode;
  paymentDueDate: string | null;
  overdueDays: number;
  creditLimit: number;
  availableCredit: number;
  totalDueToday: number;
  imputationBreakdown: PaymentAllocationBreakdown;
  projectedRemainingCutoffBalance: number;
  availableCreditAfterPayment: number;
  upcomingCutOffTotal?: number;
  upcomingPaymentDueDate?: string | null;
  evaluationDate?: string;
  compensatoryRateLabel?: string;
  moratoryRateLabel?: string;
  originalCompensatoryInterest?: number;
  overdueCompensatoryInterest?: number;
  items?: CollectionItemDetail[];
  earlySettlementOptions?: EarlySettlementOption[];
}

/**
 * Request payload for POST /api/store/payments.
 */
export interface CreatePaymentRequest {
  cutOffId: string;
  amountReceived: number;
  paymentMethod: PaymentMethod;
  operationNumber: string | null;
  paymentDate?: string;
}

/**
 * Request payload for POST /api/store/payments/early-settle.
 */
export interface EarlySettlementRequest {
  targetType: EarlySettlementTargetType;
  targetId: string;
  amountReceived: number;
  paymentMethod: PaymentMethod;
  operationNumber: string | null;
  paymentDate?: string;
}

/**
 * Official payment receipt emitted after full payment allocation.
 */
export interface PaymentReceipt {
  paymentId: string;
  receiptCode?: string;
  cutOffId: string;
  storeName: string;
  clientId: string;
  clientCode: string;
  clientName: string;
  documentNumber: string;
  currency: CurrencyCode;
  paymentDateTime: string;
  paymentMethod: PaymentMethod;
  operationNumber: string | null;
  allocation: PaymentAllocationBreakdown;
  remainingCutoffBalance: number;
  availableCreditAfterPayment: number;
}

/**
 * Client portal home view payload returned by GET /api/client/me/account.
 */
export interface ClientAccountView {
  storeName: string;
  clientFirstName: string;
  clientFullName: string;
  clientCode: string;
  documentNumber: string;
  currency: CurrencyCode;
  dueDate: string | null;
  overdueDays: number;
  totalDueToday: number;
  imputationBreakdown: PaymentAllocationBreakdown;
  creditLimit: number;
  totalDebt: number;
  availableCredit: number;
  purchases: AccountPurchaseItem[];
  activeCondition: CreditCondition;
  upcomingCutoffsTotal?: number;
  nextUpcomingDueDate?: string | null;
  projectedUpcomingTotal?: number;
  projectedUpcomingDueDate?: string | null;
  projectedUpcomingItemCount?: number;
  purchasesPage?: number;
  purchasesSize?: number;
  purchasesTotalElements?: number;
  purchasesTotalPages?: number;
}

/**
 * Client purchase history row returned by GET /api/client/me/purchases.
 */
export type ClientPurchaseItem = AccountPurchaseItem;

/**
 * Client payment history record returned by GET /api/client/me/payments.
 */
export interface ClientPaymentRecord {
  paymentId: string;
  receiptCode?: string;
  cutoffDate: string;
  paymentDateTime: string;
  currency: CurrencyCode;
  totalAmount: number;
  mora: number;
  interesCompensatorio: number;
  capital: number;
  paymentMethod: PaymentMethod;
  operationNumber: string | null;
}
