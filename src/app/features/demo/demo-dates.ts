const SPANISH_MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;

export const LIMA_TIMEZONE = 'America/Lima';
export const BCRP_WINDOW_LABEL = '01/11/2026 al 30/04/2027';

export interface DemoDateContext {
  readonly todayIso: string;
  readonly todayFull: string;
  readonly todayNatural: string;
  readonly mariaCutoffFull: string;
  readonly mariaCutoffShort: string;
  readonly mariaCutoffNatural: string;
  readonly mariaDueFull: string;
  readonly mariaDueShort: string;
  readonly mariaDueNatural: string;
  readonly mariaNextDueFull: string;
  readonly mariaNextDueShort: string;
  readonly mariaNextDueNatural: string;
  readonly elenaPurchaseFull: string;
  readonly elenaPurchaseShort: string;
  readonly elenaPurchaseNatural: string;
  readonly elenaNormalDueFull: string;
  readonly elenaNormalDueShort: string;
  readonly elenaNormalDueNatural: string;
  readonly luisCutoffFull: string;
  readonly luisCutoffShort: string;
  readonly luisCutoffNatural: string;
  readonly luisDueFull: string;
  readonly luisDueShort: string;
  readonly luisDueNatural: string;
  readonly jorgeDueFull: string;
  readonly jorgeDueShort: string;
  readonly jorgeDueNatural: string;
}

/**
 * Returns today's calendar date in Peru (America/Lima) as YYYY-MM-DD.
 */
export function getLimaTodayIso(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: LIMA_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to local calendar date if Intl timeZone is unavailable.
  }
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Shifts an ISO date string (YYYY-MM-DD) by `deltaDays` using UTC calendar math.
 */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) {
    return shiftIsoDate(getLimaTodayIso(), deltaDays);
  }
  const utc = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + deltaDays);
  const date = new Date(utc);
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) as DD/MM/YYYY.
 */
export function formatFullDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) as DD/MM.
 */
export function formatShortDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  return `${match[3]}/${match[2]}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) in natural Spanish, e.g. "28 de noviembre".
 */
export function formatNaturalDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) {
    return isoDate;
  }
  const day = Number(match[3]);
  const monthIndex = Number(match[2]) - 1;
  const monthName = SPANISH_MONTHS[monthIndex] ?? match[2];
  return `${day} de ${monthName}`;
}

/**
 * Normalizes a candidate operational date string to YYYY-MM-DD, falling back to Lima today.
 */
export function normalizeOperationalIsoDate(operationalDate?: string | null): string {
  if (operationalDate) {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(operationalDate.trim());
    if (match) {
      return match[1];
    }
  }
  return getLimaTodayIso();
}

/**
 * Computes all demo baseline dates anchored to the live operational date,
 * matching ExpoBaselineRebaser offsets.
 */
export function buildDemoDateContext(operationalDate?: string | null): DemoDateContext {
  const todayIso = normalizeOperationalIsoDate(operationalDate);
  const mariaCutoffIso = shiftIsoDate(todayIso, -16);
  const mariaDueIso = shiftIsoDate(todayIso, -5);
  const mariaNextDueIso = shiftIsoDate(todayIso, 25);
  const elenaPurchaseIso = shiftIsoDate(todayIso, -9);
  const elenaNormalDueIso = shiftIsoDate(todayIso, 25);
  let luisCutoffIso = shiftIsoDate(todayIso, -2);
  // ExpoBaselineRebaser uses cycle days in the range 1 to 28.
  while (Number(luisCutoffIso.slice(-2)) > 28 || Number(shiftIsoDate(luisCutoffIso, 10).slice(-2)) > 28) {
    luisCutoffIso = shiftIsoDate(luisCutoffIso, -1);
  }
  const luisDueIso = shiftIsoDate(luisCutoffIso, 10);
  const jorgeDueIso = shiftIsoDate(todayIso, -66);

  return {
    todayIso,
    todayFull: formatFullDate(todayIso),
    todayNatural: formatNaturalDate(todayIso),
    mariaCutoffFull: formatFullDate(mariaCutoffIso),
    mariaCutoffShort: formatShortDate(mariaCutoffIso),
    mariaCutoffNatural: formatNaturalDate(mariaCutoffIso),
    mariaDueFull: formatFullDate(mariaDueIso),
    mariaDueShort: formatShortDate(mariaDueIso),
    mariaDueNatural: formatNaturalDate(mariaDueIso),
    mariaNextDueFull: formatFullDate(mariaNextDueIso),
    mariaNextDueShort: formatShortDate(mariaNextDueIso),
    mariaNextDueNatural: formatNaturalDate(mariaNextDueIso),
    elenaPurchaseFull: formatFullDate(elenaPurchaseIso),
    elenaPurchaseShort: formatShortDate(elenaPurchaseIso),
    elenaPurchaseNatural: formatNaturalDate(elenaPurchaseIso),
    elenaNormalDueFull: formatFullDate(elenaNormalDueIso),
    elenaNormalDueShort: formatShortDate(elenaNormalDueIso),
    elenaNormalDueNatural: formatNaturalDate(elenaNormalDueIso),
    luisCutoffFull: formatFullDate(luisCutoffIso),
    luisCutoffShort: formatShortDate(luisCutoffIso),
    luisCutoffNatural: formatNaturalDate(luisCutoffIso),
    luisDueFull: formatFullDate(luisDueIso),
    luisDueShort: formatShortDate(luisDueIso),
    luisDueNatural: formatNaturalDate(luisDueIso),
    jorgeDueFull: formatFullDate(jorgeDueIso),
    jorgeDueShort: formatShortDate(jorgeDueIso),
    jorgeDueNatural: formatNaturalDate(jorgeDueIso),
  };
}
