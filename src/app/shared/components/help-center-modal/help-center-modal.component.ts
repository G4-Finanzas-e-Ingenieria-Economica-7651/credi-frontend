import { Component, ElementRef, effect, input, output, signal, viewChild } from '@angular/core';
import { UserRole } from '../../../core/models/domain.models';
import { OutlineIconComponent } from '../outline-icon/outline-icon.component';
import {
  finishDialogOutsidePointer,
  startDialogOutsidePointer,
  syncNativeDialogOpen,
} from '../../utils/dialog.util';

interface HelpGuideSection {
  title: string;
  body: string;
}

interface HelpFaqItem {
  question: string;
  answer: string;
}

const ROLE_GUIDES: Record<UserRole, HelpGuideSection[]> = {
  ADMIN_NEGOCIO: [
    {
      title: '1. Registro crediticio y topes BCRP',
      body: 'Configura la moneda (PEN o USD), linea de credito, plazo maximo (1 a 12 meses), tasa compensatoria y moratoria (efectiva o nominal), dia de corte (1 a 28), hora de cierre y dia de pago. Credi calcula la TEM equivalente con base 360/30 y valida que ninguna tasa supere el tope vigente del BCRP.',
    },
    {
      title: '2. Catalogo sin stock ni impuestos',
      body: 'Cada producto define precio al contado, precio de lista al credito (mayor o igual al contado) y modalidad permitida (Pago unico, En cuotas o ambas). No se controla stock ni IGV.',
    },
    {
      title: '3. Venta a credito y Simulador Frances',
      body: 'Si la compra ocurre antes de la hora de corte, entra en la lista de pago de ese ciclo; si ocurre despues, pasa al ciclo siguiente. En cuotas se aplica el metodo frances vencido con capitalizacion de dias de gracia hasta la primera fecha de pago.',
    },
    {
      title: '4. Cobranza e imputacion legal',
      body: 'Los clientes con atraso mayor a 30 dias quedan bloqueados automaticamente. Segun el Art. 1221 del Codigo Civil no se aceptan pagos parciales de una lista al corte salvo autorizacion legal o contractual. Por Art. 1257 C.C., Credi no cobra gastos ni portes (S/ 0.00); el pago cubre 1. Interes moratorio, 2. Interes compensatorio y 3. Capital.',
    },
  ],
  CLIENTE: [
    {
      title: '1. Que significa Debes pagar hoy',
      body: 'Muestra el total exacto de tu lista de pago generada al corte, sumando el capital exigible, el interes compensatorio del periodo y, si vencio la fecha limite, el interes moratorio por los dias de atraso.',
    },
    {
      title: '2. Por que el pago es completo',
      body: 'Por el Art. 1221 del Codigo Civil peruano, no se aceptan pagos parciales sobre una lista al corte salvo autorizacion legal o contractual. El abono debe cubrir el total exigible en efectivo, Yape/Plin o POS directamente en la tienda.',
    },
    {
      title: '3. Orden legal de imputacion',
      body: 'Cuando realizas un pago en tienda, Credi no cobra gastos ni portes (S/ 0.00); el pago cubre 1. Interes moratorio, 2. Interes compensatorio y 3. Capital (Art. 1257 del Codigo Civil).',
    },
    {
      title: '4. Credito disponible y condiciones',
      body: 'Tu disponible es tu linea autorizada menos la deuda vigente (capital mas cuotas futuras con su interes). Puedes descargar tu estado de cuenta en PDF en cualquier momento.',
    },
  ],
  ADMIN_SISTEMA: [
    {
      title: '1. Alta, baja y reactivacion de tiendas',
      body: 'Registra comercios con RUC unico de 11 digitos, razon social, giro, direccion, telefono y correo del administrador. Al dar de alta se genera una clave temporal. Las tiendas inactivas conservan su fecha de baja y pueden reactivarse.',
    },
    {
      title: '2. Usuarios y claves temporales',
      body: 'Desde Usuarios puedes revisar administradores de tienda, clientes y cuentas del sistema, cambiar su estado (Activo, Bloqueado o Inactivo) o restablecer su contrasena generando una clave temporal segura.',
    },
    {
      title: '3. Topes de tasa BCRP (Circular 0008-2021-BCRP)',
      body: 'Publica y consulta las tasas maximas semestrales compensatorias y moratorias en PEN y USD. Credi bloquea automaticamente cualquier registro de condiciones que supere el tope vigente.',
    },
    {
      title: '4. Auditoria de operaciones',
      body: 'Cada inicio de sesion, alta o baja de tienda, cambio de condiciones crediticias, compra o cobranza queda registrado en la bitacora con fecha, usuario, entidad y detalle JSON.',
    },
  ],
};

const ROLE_FAQS: Record<UserRole, HelpFaqItem[]> = {
  ADMIN_NEGOCIO: [
    {
      question: 'Como calcula Credi la TEM a partir de la TEA?',
      answer: 'Usa ano comercial de 360 dias y mes de 30 dias: TEM = (1 + TEA)^(30/360) - 1, expresada con 7 decimales de precision (por ejemplo, 18.50 % TEA equivale a 1.4245748 % TEM).',
    },
    {
      question: 'Que pasa si el dia de pago es menor o igual al dia de corte?',
      answer: 'Si el corte es el dia 25 y el pago el dia 05, la fecha limite de pago corresponde al dia 05 del mes calendario siguiente.',
    },
    {
      question: 'Por que un producto aparece como Solo fin de mes o Solo en cuotas?',
      answer: 'Segun las modalidades marcadas en Catalogo: si un producto no admite cuotas solo va en Pago unico; si es exclusivo de cuotas requiere elegir cuotas (2 a 12) y no puede mezclarse con productos de solo fin de mes.',
    },
  ],
  CLIENTE: [
    {
      question: 'Puedo abonar una parte de mi deuda y dejar el resto para despues?',
      answer: 'No. Cada lista al corte debe cancelarse por el monto total exigible a la fecha de consulta en la tienda.',
    },
    {
      question: 'Que ocurre si me atraso mas de 30 dias?',
      answer: 'Tu linea queda bloqueada temporalmente y no podras registrar nuevas compras a credito hasta regularizar tu lista vencida.',
    },
  ],
  ADMIN_SISTEMA: [
    {
      question: 'Que sucede con los clientes de una tienda dada de baja?',
      answer: 'Sus datos historicos, compras y auditoria se conservan intactos, pero la tienda queda suspendida hasta que decidas reactivarla.',
    },
    {
      question: 'Las contrasenas se ven en la auditoria?',
      answer: 'Nunca. Las contrasenas se cifran con BCrypt y la auditoria omite cualquier credencial o token.',
    },
  ],
};

/**
 * Native <dialog>-backed Help Center modal providing Peruvian financial rules, workflows, and FAQs.
 */
@Component({
  selector: 'app-help-center-modal',
  standalone: true,
  imports: [OutlineIconComponent],
  template: `
    <dialog
      #helpDialog
      [attr.closedby]="'any'"
      aria-labelledby="help-center-title"
      data-testid="help-center-modal"
      (close)="onNativeClose()"
      (pointerdown)="onDialogPointerDown($event)"
      (pointerup)="onDialogPointerUp($event)"
      class="credi-dialog credi-dialog-lg"
    >
      <div class="flex items-center justify-between px-5 py-4 border-b border-border bg-paper shrink-0">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-9 h-9 rounded-[10px] bg-emerald-soft text-emerald flex items-center justify-center shrink-0">
            <app-outline-icon name="library" [size]="18"></app-outline-icon>
          </div>
          <div class="min-w-0">
            <h2 id="help-center-title" class="text-base font-bold text-ink truncate">
              Centro de ayuda · Credi
            </h2>
            <p class="text-xs text-slate truncate">
              Guias operativas por perfil y reglas del sistema
            </p>
          </div>
        </div>
        <button
          type="button"
          (click)="requestClose()"
          aria-label="Cerrar centro de ayuda"
          data-testid="help-center-close-btn"
          class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[10px] text-slate hover:text-ink hover:bg-gray-100 shrink-0"
        >
          <app-outline-icon name="close" [size]="20"></app-outline-icon>
        </button>
      </div>

      <div class="px-5 pt-3 pb-2 border-b border-border bg-white shrink-0">
        <div class="grid grid-cols-3 gap-1.5 p-1 rounded-[10px] bg-gray-100" role="tablist" aria-label="Guias por perfil">
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'ADMIN_NEGOCIO'"
            [attr.data-dialog-autofocus]="activeTab() === 'ADMIN_NEGOCIO' ? '' : null"
            (click)="activeTab.set('ADMIN_NEGOCIO')"
            data-testid="help-tab-store"
            class="min-h-[44px] px-3 rounded-[8px] text-xs sm:text-sm font-semibold transition-colors"
            [class.bg-white]="activeTab() === 'ADMIN_NEGOCIO'"
            [class.text-emerald]="activeTab() === 'ADMIN_NEGOCIO'"
            [class.shadow-sm]="activeTab() === 'ADMIN_NEGOCIO'"
            [class.text-slate]="activeTab() !== 'ADMIN_NEGOCIO'"
          >
            Tienda
          </button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'CLIENTE'"
            [attr.data-dialog-autofocus]="activeTab() === 'CLIENTE' ? '' : null"
            (click)="activeTab.set('CLIENTE')"
            data-testid="help-tab-client"
            class="min-h-[44px] px-3 rounded-[8px] text-xs sm:text-sm font-semibold transition-colors"
            [class.bg-white]="activeTab() === 'CLIENTE'"
            [class.text-emerald]="activeTab() === 'CLIENTE'"
            [class.shadow-sm]="activeTab() === 'CLIENTE'"
            [class.text-slate]="activeTab() !== 'CLIENTE'"
          >
            Cliente
          </button>
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="activeTab() === 'ADMIN_SISTEMA'"
            [attr.data-dialog-autofocus]="activeTab() === 'ADMIN_SISTEMA' ? '' : null"
            (click)="activeTab.set('ADMIN_SISTEMA')"
            data-testid="help-tab-admin"
            class="min-h-[44px] px-3 rounded-[8px] text-xs sm:text-sm font-semibold transition-colors"
            [class.bg-white]="activeTab() === 'ADMIN_SISTEMA'"
            [class.text-emerald]="activeTab() === 'ADMIN_SISTEMA'"
            [class.shadow-sm]="activeTab() === 'ADMIN_SISTEMA'"
            [class.text-slate]="activeTab() !== 'ADMIN_SISTEMA'"
          >
            Admin. sistema
          </button>
        </div>
      </div>

      <div class="p-5 overflow-y-auto space-y-5 flex-1 min-h-0">
        <section class="space-y-2.5">
          <h3 class="text-xs font-bold uppercase tracking-wider text-muted">
            Guia operativa
          </h3>
          <div class="space-y-2.5">
            @for (item of currentGuides(); track item.title) {
              <div class="rounded-[10px] border border-border bg-paper p-3.5">
                <p class="text-sm font-bold text-ink mb-1">{{ item.title }}</p>
                <p class="text-xs sm:text-[13px] text-slate leading-relaxed">{{ item.body }}</p>
              </div>
            }
          </div>
        </section>

        <section class="space-y-2.5">
          <h3 class="text-xs font-bold uppercase tracking-wider text-muted">
            Preguntas frecuentes
          </h3>
          <div class="space-y-2">
            @for (faq of currentFaqs(); track faq.question) {
              <div class="rounded-[10px] border border-border bg-white p-3.5">
                <p class="text-sm font-semibold text-ink mb-1">{{ faq.question }}</p>
                <p class="text-xs sm:text-[13px] text-slate leading-relaxed">{{ faq.answer }}</p>
              </div>
            }
          </div>
        </section>
      </div>

      <div class="px-5 py-3 border-t border-border bg-paper flex items-center justify-between gap-3 shrink-0">
        <p class="text-xs text-muted">
          Rigor financiero: ano comercial 360 dias · Art. 1221 y 1257 C.C.
        </p>
        <button
          type="button"
          (click)="requestClose()"
          data-testid="help-center-done-btn"
          class="credi-btn-primary"
        >
          Entendido
        </button>
      </div>
    </dialog>
  `,
})
export class HelpCenterModalComponent {
  /** Controls modal visibility. */
  public readonly isOpen = input.required<boolean>();

  /** Preselected profile tab when opening the modal. */
  public readonly initialRole = input<UserRole>('ADMIN_NEGOCIO');

  /** Emitted when the user dismisses the Help Center modal. */
  public readonly closed = output<void>();

  /** Active guide tab selected inside the modal. */
  public readonly activeTab = signal<UserRole>('ADMIN_NEGOCIO');

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('helpDialog');
  private pointerStartedOutside = false;

  constructor() {
    effect(() => {
      const open = this.isOpen();
      if (open) {
        this.activeTab.set(this.initialRole());
      }
      const dialog = this.dialogRef()?.nativeElement;
      syncNativeDialogOpen(dialog, open);
      if (open && dialog) {
        queueMicrotask(() => {
          const activeTabBtn = dialog.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
          activeTabBtn?.focus();
        });
      }
    });
  }

  /**
   * Closes the native dialog and emits closure to parent.
   */
  public requestClose(): void {
    syncNativeDialogOpen(this.dialogRef()?.nativeElement, false);
    this.closed.emit();
  }

  /**
   * Synchronizes Angular signal state when the browser closes the dialog via Escape or closedby="any".
   */
  public onNativeClose(): void {
    if (this.isOpen()) {
      this.closed.emit();
    }
  }

  /**
   * Records outside pointerdown on browsers without closedby="any" support.
   *
   * @param event Pointer down event fired on the dialog element.
   */
  public onDialogPointerDown(event: PointerEvent): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (!dialog) {
      return;
    }
    this.pointerStartedOutside = startDialogOutsidePointer(event, dialog);
  }

  /**
   * Completes fallback outside click dismissal on pointerup.
   *
   * @param event Pointer up event fired on the dialog element.
   */
  public onDialogPointerUp(event: PointerEvent): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (!dialog) {
      return;
    }
    const shouldClose = finishDialogOutsidePointer(this.pointerStartedOutside, event, dialog);
    this.pointerStartedOutside = false;
    if (shouldClose) {
      this.requestClose();
    }
  }

  /**
   * Returns the operational guide sections for the currently selected role tab.
   *
   * @returns List of guide sections.
   */
  public currentGuides(): HelpGuideSection[] {
    return ROLE_GUIDES[this.activeTab()];
  }

  /**
   * Returns the FAQ items for the currently selected role tab.
   *
   * @returns List of FAQ entries.
   */
  public currentFaqs(): HelpFaqItem[] {
    return ROLE_FAQS[this.activeTab()];
  }
}
