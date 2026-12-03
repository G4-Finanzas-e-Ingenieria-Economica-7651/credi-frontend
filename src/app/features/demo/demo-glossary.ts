import { normalizeDemoText } from '../../core/demo/demo-op-runner';
import { BCRP_WINDOW_LABEL, buildDemoDateContext } from './demo-dates';
import { DemoTerm } from './demo-script.model';

const TERM_ALIASES: Readonly<Record<string, string>> = {
  tna: 'tna y capitalizacion',
  tea: 'tea (tasa efectiva anual)',
  tem: 'tem (tasa efectiva mensual)',
  ted: 'ted (tasa efectiva diaria)',
  'tope bcrp': 'topes bcrp',
  'topes bcrp': 'topes bcrp',
  corte: 'corte (dia y hora de corte)',
  'art. 1221 c.c.': 'pago integro (art. 1221 c.c.)',
  'art. 1257 c.c.': 'imputacion de pagos (art. 1257 c.c.)',
  'metodo frances': 'metodo frances (cuota constante)',
  "p'": "p' (capital al final de la gracia)",
  mora: 'interes moratorio (mora)',
};

/**
 * Builds the glossary anchored to the live operational date. Definitions follow the backend rules
 * (ClientBalanceService, CutoffOverdueCalculator, PaymentAllocationService, FinancialEngine).
 */
export function buildDemoGlossary(operationalDate?: string | null): readonly DemoTerm[] {
  const d = buildDemoDateContext(operationalDate);
  return [
    {
      term: 'Exigible hoy',
      definition:
        'Lo que el cliente ya está obligado a pagar a la fecha: las listas cuya fecha de pago ya llegó, '
        + 'con sus intereses calculados hasta hoy. No incluye cuotas ni compras que vencen después.',
      example: 'María Mendoza: S/ 143.19 exigibles de una deuda total de S/ 425.17.',
    },
    {
      term: 'Vencido / con atraso',
      definition:
        'Una lista está vencida cuando pasó su fecha de pago sin pagarse. Desde el día siguiente '
        + 'corren los días de atraso, la mora y el compensatorio por atraso.',
      example: `La lista de María venció el ${d.mariaDueFull}: hoy lleva 5 días de atraso.`,
    },
    {
      term: 'Por vencer',
      definition: 'Obligaciones ya programadas cuya fecha de pago todavía no llega. No generan mora.',
      example: `María: S/ 128.61 que vencen el ${d.mariaNextDueFull} (cuota 2 de REC-8102 y cuota 1 de REC-8921).`,
    },
    {
      term: 'Deuda total',
      definition:
        'Todo lo que el cliente debe: lo exigible hoy más las cuotas y compras que vencen más adelante.',
      example: 'María: 143.19 exigibles + 281.98 en cuotas futuras = S/ 425.17.',
    },
    {
      term: 'Línea de crédito y disponible',
      definition:
        'La línea es el máximo que la tienda le fía al cliente. El disponible es la línea menos toda '
        + 'su deuda vigente; una compra a crédito no puede superarlo.',
      example: 'María: línea 500.00 menos deuda 425.17 = disponible S/ 74.83.',
    },
    {
      term: 'Corte (día y hora de corte)',
      definition:
        'El cierre del ciclo de compras de un cliente. Lo comprado hasta ese momento entra en la lista '
        + 'del ciclo; lo comprado después, en la del siguiente.',
      example: `María cerró su ciclo el ${d.mariaCutoffShort} a las 23:59. Luis cerró el ${d.luisCutoffShort} a las 23:59.`,
    },
    {
      term: 'Lista al corte',
      definition:
        'El documento que agrupa lo que el cliente debe pagar por un ciclo: compras al pago único, '
        + 'cuotas que vencen en ese ciclo y su interés compensatorio.',
      example: `Lista de María del ${d.mariaCutoffShort}: capital 138.03 + interés 4.75 = S/ 142.78, a pagar el ${d.mariaDueShort}.`,
    },
    {
      term: 'Fecha de pago / vencimiento',
      definition:
        'El día pactado para pagar la lista del ciclo. Si el día de pago es mayor que el de corte, '
        + 'cae en el mismo mes; si no, en el mes siguiente.',
      example: `María: corte ${d.mariaCutoffShort}, pago ${d.mariaDueShort}. Luis: corte ${d.luisCutoffShort}, pago ${d.luisDueShort}.`,
    },
    {
      term: 'Pago único',
      definition:
        'La compra se paga completa en la fecha de pago de su ciclo, con el interés compensatorio de '
        + 'los días desde la compra hasta esa fecha.',
      example: 'REC-8840 de María: S/ 38.50 comprados 24 días antes de su vencimiento.',
    },
    {
      term: 'Periodo de gracia',
      definition:
        'En una compra en cuotas, los días entre la compra y la primera fecha de pago del ciclo. '
        + 'No se paga cuota todavía, pero el capital se capitaliza con la tasa diaria (TED).',
      example: 'Compra en 3 cuotas hoy: los días hasta la primera fecha de pago capitalizan el saldo inicial.',
    },
    {
      term: "P' (capital al final de la gracia)",
      definition:
        "El capital capitalizado durante la gracia: P' = P * (1 + TED)^días. Es la base para calcular las cuotas.",
      example: "Con 25 días de gracia sobre S/ 180.00 a TED de Elena: P' = S/ 183.02.",
    },
    {
      term: 'TEA (tasa efectiva anual)',
      definition:
        'La tasa que realmente se paga en un año, con la capitalización ya incluida. '
        + 'Es la base para comparar con los topes del BCRP.',
      example: 'María: TEA 18.50 %. Elena: TEA 27.1147500 %.',
    },
    {
      term: 'TNA y capitalización',
      definition:
        'La TNA es una tasa nominal: se divide entre los periodos de capitalización del año. '
        + 'Su equivalente efectiva es TEA = (1 + TNA/m)^m - 1, en año comercial de 360 días.',
      example: 'TNA 24 % con capitalización diaria -> TEA 27.1147500 %.',
    },
    {
      term: 'TEM (tasa efectiva mensual)',
      definition: 'TEM = (1 + TEA)^(30/360) - 1, con mes comercial de 30 días. Es la tasa de las cuotas.',
      example: 'Elena: TEM 2.0194542 %.',
    },
    {
      term: 'TED (tasa efectiva diaria)',
      definition:
        'TED = (1 + TEA)^(1/360) - 1. Se usa para los días de gracia, el pago único, el atraso y el pago anticipado.',
      example: 'Elena: TED 0.0666667 % diario.',
    },
    {
      term: 'TCEA',
      definition:
        'Tasa de costo efectivo anual: la TIR de todos los pagos del cronograma en sus fechas reales, '
        + 'anualizada en base 360. Incluye la gracia; en Credi no hay comisiones ni seguros.',
      example: 'Compra de Elena en 3 cuotas (25 d de gracia): TCEA 26.7691901 %.',
    },
    {
      term: 'Interés compensatorio',
      definition: 'El precio por usar el dinero del crédito, a la tasa pactada. Corre desde la compra hasta el pago.',
      example: `Lista de María: S/ 4.75 de compensatorio hasta el ${d.mariaDueShort}.`,
    },
    {
      term: 'Compensatorio por atraso',
      definition:
        'Después del vencimiento, el compensatorio no se detiene: sigue corriendo sobre el capital '
        + 'vencido por cada día de atraso.',
      example: 'María: S/ 0.34 adicionales por 5 días de atraso (total compensatorio S/ 5.09).',
    },
    {
      term: 'Interés moratorio (mora)',
      definition:
        'La penalidad por pagar tarde, a la tasa moratoria pactada, sobre el capital vencido. '
        + 'Corre desde el día siguiente al vencimiento y se suma al compensatorio.',
      example: 'María: mora S/ 0.07 por 5 días a TEA moratoria 3.50 %.',
    },
    {
      term: 'Imputación de pagos (Art. 1257 C.C.)',
      definition:
        'El orden legal en que se aplica lo pagado: primero intereses y al final capital. Credi imputa '
        + 'mora, luego compensatorio y finalmente capital.',
      example: 'Cobro de María (S/ 143.19): S/ 0.07 mora -> S/ 5.09 compensatorio -> S/ 138.03 capital.',
    },
    {
      term: 'Pago íntegro (Art. 1221 C.C.)',
      definition:
        'El acreedor no está obligado a aceptar pagos parciales de una lista exigible: se cobra el total exigible del ciclo.',
    },
    {
      term: 'Topes BCRP',
      definition:
        'Tasas máximas que fija el BCRP para créditos de consumo, por semestre. No se puede pactar '
        + 'por encima. El tope moratorio es el 15 % del compensatorio, truncado a dos decimales.',
      example: `Vigentes del ${BCRP_WINDOW_LABEL}: compensatoria 114.68 %, moratoria 17.20 %.`,
    },
    {
      term: 'Ley 27291',
      definition:
        'Permite manifestar la voluntad y aceptar condiciones crediticias por medios electrónicos. '
        + 'Es la base legal de la casilla de aceptación del cliente.',
    },
    {
      term: 'Método francés (cuota constante)',
      definition:
        "Todas las cuotas son iguales: R = P' * i / (1 - (1 + i)^-n). Al inicio se paga más interés "
        + 'y al final más capital.',
      example: "Con P' 183.02, i = 2.0194542 % y n = 3 -> cuota R = S/ 63.49.",
    },
    {
      term: 'Saldo insoluto',
      definition: 'El capital que falta pagar después de cada cuota. Con la última cuota llega exactamente a 0.00.',
    },
    {
      term: 'Pago anticipado (liquidación)',
      definition:
        'Pagar antes de la fecha de pago: se cobra el capital más el compensatorio de los días '
        + 'transcurridos hasta hoy, no hasta el vencimiento.',
      example: `Elena REC-9105 (9 días desde el ${d.elenaPurchaseShort}): paga S/ 241.44 hoy en vez de S/ 245.50 el ${d.elenaNormalDueShort} (ahorra S/ 4.06).`,
    },
    {
      term: 'Bloqueo',
      definition:
        'Un cliente con más de 30 días de atraso queda bloqueado automáticamente; la tienda también '
        + 'puede bloquearlo manualmente. No puede comprar a crédito hasta regularizar.',
      example: `Jorge Benítez: venció el ${d.jorgeDueShort}, hoy lleva 66 días de atraso y está bloqueado.`,
    },
    {
      term: 'Producto agotado',
      definition:
        'Estado del catálogo para artículos temporalmente sin stock. Sigue visible en la pestaña Agotados, '
        + 'pero el punto de venta bloquea su venta a crédito hasta que la tienda reponga el stock.',
      example: 'BEB-003 aparece como Agotado en Catálogo y deshabilitado en Vender.',
    },
    {
      term: 'Año comercial 360/30 y redondeo',
      definition:
        'Las tasas se convierten con año de 360 días y mes de 30. Los montos se calculan con '
        + 'BigDecimal de alta precisión y se redondean a céntimos con HALF_UP.',
    },
    {
      term: 'Modo sin conexión',
      definition:
        'Sin internet la tienda sigue vendiendo: la venta queda en cola local y se sincroniza sola al volver la red. '
        + 'El servidor vuelve a validar la línea y los precios.',
    },
  ];
}

/** Default glossary anchored to today's Lima operational date. */
export const DEMO_GLOSSARY: readonly DemoTerm[] = buildDemoGlossary();

/**
 * Resolves a short chip label (e.g. "TEA", "Art. 1257 C.C.", "Tope BCRP") to its glossary entry.
 */
export function resolveGlossaryTerm(chip: string, glossary: readonly DemoTerm[]): DemoTerm | null {
  const normalizedChip = normalizeDemoText(chip);
  if (!normalizedChip) {
    return null;
  }
  const aliasTarget = TERM_ALIASES[normalizedChip];
  if (aliasTarget) {
    const byAlias = glossary.find((entry) => normalizeDemoText(entry.term) === aliasTarget);
    if (byAlias) {
      return byAlias;
    }
  }
  const exact = glossary.find((entry) => normalizeDemoText(entry.term) === normalizedChip);
  if (exact) {
    return exact;
  }
  return (
    glossary.find((entry) => {
      const normalizedTerm = normalizeDemoText(entry.term);
      return normalizedTerm.startsWith(normalizedChip) || normalizedTerm.includes(normalizedChip);
    }) ?? null
  );
}
