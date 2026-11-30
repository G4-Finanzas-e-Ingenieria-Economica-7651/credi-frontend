import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { HealthStatusResponse } from '../models/domain.models';

/**
 * Provides the authoritative server/operational clock for POS, Simulator, and Collections.
 * Synchronizes against GET /api/health on startup and falls back safely to browser Date when offline.
 */
@Injectable({ providedIn: 'root' })
export class OperationalClockService {
  private readonly http = inject(HttpClient);

  private readonly _offsetMs = signal<number>(0);
  private readonly _fixedClock = signal<boolean>(false);
  private readonly _fixedWallClockMs = signal<number | null>(null);
  private readonly _operationalDate = signal<string>(formatYmd(new Date()));
  private readonly _syncVersion = signal<number>(0);

  /** Server-to-local wall-clock offset in milliseconds. */
  public readonly offsetMs = this._offsetMs.asReadonly();

  /** Whether the backend is currently pinned to a deterministic fixed clock. */
  public readonly isFixedClock = this._fixedClock.asReadonly();

  /** Operational date string in YYYY-MM-DD format. */
  public readonly operationalDate = this._operationalDate.asReadonly();

  /** Monotonic counter incremented after each successful health clock sync. */
  public readonly syncVersion = this._syncVersion.asReadonly();

  constructor() {
    this.sync().subscribe();
  }

  /**
   * Refreshes operational clock metadata silently from GET /api/health.
   * Falls back safely to existing/browser time if offline (status === 0) or transient error occurs.
   *
   * @returns Observable completing once sync finishes or safely falls back.
   */
  public sync(): Observable<void> {
    return this.http.get<HealthStatusResponse>(`${environment.apiUrl}/health`).pipe(
      tap((res) => {
        this.applyHealthResponse(res);
      }),
      map(() => void 0),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 0 && this._fixedWallClockMs() === null) {
          this._operationalDate.set(formatYmd(this.now()));
        }
        return of(void 0);
      }),
    );
  }

  /**
   * Returns the current operational Date aligned to the server clock (or browser Date offline).
   *
   * @returns Operational Date instance.
   */
  public now(): Date {
    const fixedMs = this._fixedWallClockMs();
    if (this._fixedClock() && fixedMs !== null) {
      return new Date(fixedMs);
    }
    return new Date(Date.now() + this._offsetMs());
  }

  /**
   * Formats the current operational clock timestamp as 'YYYY-MM-DDTHH:mm:ss'.
   *
   * @returns Local ISO datetime string with second precision.
   */
  public nowLocalInputValue(): string {
    const current = this.now();
    const yyyy = String(current.getFullYear());
    const mm = pad2(current.getMonth() + 1);
    const dd = pad2(current.getDate());
    const hh = pad2(current.getHours());
    const min = pad2(current.getMinutes());
    const ss = pad2(current.getSeconds());
    return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}`;
  }

  /**
   * Formats the operational clock date and time for store headers ('DD/MM/YYYY · HH:mm').
   *
   * @returns Formatted Peruvian date and time label.
   */
  public todayLabel(): string {
    const current = this.now();
    const dd = pad2(current.getDate());
    const mm = pad2(current.getMonth() + 1);
    const yyyy = current.getFullYear();
    const hh = pad2(current.getHours());
    const min = pad2(current.getMinutes());
    return `${dd}/${mm}/${yyyy} · ${hh}:${min}`;
  }

  /**
   * Formats the current operational date in Peruvian DD/MM/YYYY notation.
   *
   * @returns Formatted operational date label.
   */
  public operationalDateLabel(): string {
    const raw = this._operationalDate();
    const parts = raw.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    const current = this.now();
    return `${pad2(current.getDate())}/${pad2(current.getMonth() + 1)}/${current.getFullYear()}`;
  }

  private applyHealthResponse(res: HealthStatusResponse | null | undefined): void {
    if (!res) {
      return;
    }

    const wallClockDate = parseServerWallClock(res.serverTime, res.operationalDate);
    if (wallClockDate !== null) {
      const wallMs = wallClockDate.getTime();
      this._offsetMs.set(wallMs - Date.now());
      this._fixedWallClockMs.set(res.fixedClock ? wallMs : null);
    } else {
      this._fixedWallClockMs.set(null);
    }

    this._fixedClock.set(Boolean(res.fixedClock));

    if (res.operationalDate && /^\d{4}-\d{2}-\d{2}$/.test(res.operationalDate)) {
      this._operationalDate.set(res.operationalDate);
    } else if (wallClockDate !== null) {
      this._operationalDate.set(formatYmd(wallClockDate));
    } else {
      this._operationalDate.set(formatYmd(this.now()));
    }

    this._syncVersion.update((v) => v + 1);
  }
}

function parseServerWallClock(
  serverTime: string | undefined,
  operationalDate: string | undefined,
): Date | null {
  if (serverTime) {
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(serverTime.trim());
    if (match) {
      return new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        Number(match[4]),
        Number(match[5]),
        Number(match[6]),
      );
    }
    const parsed = Date.parse(serverTime);
    if (Number.isFinite(parsed)) {
      return new Date(parsed);
    }
  }

  if (operationalDate) {
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(operationalDate.trim());
    if (dateMatch) {
      const localNow = new Date();
      return new Date(
        Number(dateMatch[1]),
        Number(dateMatch[2]) - 1,
        Number(dateMatch[3]),
        localNow.getHours(),
        localNow.getMinutes(),
        localNow.getSeconds(),
      );
    }
  }

  return null;
}

function formatYmd(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}
