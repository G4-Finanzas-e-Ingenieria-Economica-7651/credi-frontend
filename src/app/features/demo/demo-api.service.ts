import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** localStorage key holding the presenter demo key. */
export const DEMO_KEY_STORAGE_KEY = 'credi_demo_key';

/** Named restore point stored on the server. */
export interface DemoCheckpoint {
  name: string;
  step: number | null;
  createdAt: string;
}

/** Server demo status snapshot (GET /api/demo/status). */
export interface DemoStatus {
  enabled: boolean;
  systemDate: string;
  systemDateTime: string;
  checkpoints: DemoCheckpoint[];
  counts: { clients: number; purchases: number; payments: number };
}

/** Result of restoring a checkpoint or resetting the demo data. */
export interface DemoRestoreResult {
  restored: string;
  removedCheckpoints: string[];
  status: DemoStatus;
}

/**
 * Builds the checkpoint name used by the console for a script step.
 *
 * @param index Position of the step in the demo script.
 * @returns Checkpoint name such as "paso-3".
 */
export function demoCheckpointName(index: number): string {
  return `paso-${index}`;
}

/**
 * HTTP client for the presenter-only demo API (/api/demo/**) and the public health endpoint.
 * Every demo call carries the X-Demo-Key header read from localStorage.
 */
@Injectable({ providedIn: 'root' })
export class DemoApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;
  private readonly _key = signal<string | null>(DemoApiService.readStoredKey());

  /** Current demo key, or null when none is stored. */
  public readonly key = this._key.asReadonly();

  private static readStoredKey(): string | null {
    try {
      const value = localStorage.getItem(DEMO_KEY_STORAGE_KEY);
      return value && value.trim().length > 0 ? value : null;
    } catch {
      return null;
    }
  }

  /**
   * Stores the demo key in localStorage.
   *
   * @param value Key typed by the presenter; blank values remove the key.
   */
  setKey(value: string): void {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      this.clearKey();
      return;
    }
    try {
      localStorage.setItem(DEMO_KEY_STORAGE_KEY, trimmed);
    } catch {
      // Storage unavailable: the key still works for the current page load.
    }
    this._key.set(trimmed);
  }

  /** Removes the stored demo key. */
  clearKey(): void {
    try {
      localStorage.removeItem(DEMO_KEY_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
    this._key.set(null);
  }

  /**
   * Pings the public health endpoint (also keeps a sleeping Render instance awake).
   *
   * @returns Observable emitting the health payload.
   */
  health(): Observable<unknown> {
    return this.http.get<unknown>(`${this.baseUrl}/health`);
  }

  /**
   * Reads the demo status (system date, checkpoints, row counts).
   *
   * @returns Observable with the status snapshot.
   */
  status(): Observable<DemoStatus> {
    return this.http.get<DemoStatus>(`${this.baseUrl}/demo/status`, { headers: this.headers() });
  }

  /**
   * Saves or overwrites a restore point.
   *
   * @param name Checkpoint name, e.g. "paso-4".
   * @param step Script step index associated with the checkpoint.
   * @returns Observable with the stored checkpoint.
   */
  saveCheckpoint(name: string, step: number): Observable<DemoCheckpoint> {
    return this.http.put<DemoCheckpoint>(
      `${this.baseUrl}/demo/checkpoints/${encodeURIComponent(name)}`,
      null,
      { headers: this.headers(), params: { step } },
    );
  }

  /**
   * Restores the database to a saved checkpoint (deleting checkpoints with a larger step).
   *
   * @param name Checkpoint name to restore.
   * @returns Observable with the restore result and fresh status.
   */
  restoreCheckpoint(name: string): Observable<DemoRestoreResult> {
    return this.http.post<DemoRestoreResult>(
      `${this.baseUrl}/demo/checkpoints/${encodeURIComponent(name)}/restore`,
      null,
      { headers: this.headers() },
    );
  }

  /**
   * Restores the original seed data and deletes all step checkpoints.
   *
   * @returns Observable with the restore result and fresh status.
   */
  reset(): Observable<DemoRestoreResult> {
    return this.http.post<DemoRestoreResult>(`${this.baseUrl}/demo/reset`, null, {
      headers: this.headers(),
    });
  }

  private headers(): HttpHeaders {
    return new HttpHeaders({ 'X-Demo-Key': this._key() ?? '' });
  }
}
