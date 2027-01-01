import { Injectable, signal } from '@angular/core';

export interface ConfirmRequest { title: string; text: string; yes: string; no?: string }

/** One accessible "are you sure?" dialog for the whole app. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly request = signal<ConfirmRequest | null>(null);
  private resolve?: (ok: boolean) => void;

  ask(request: ConfirmRequest): Promise<boolean> {
    this.resolve?.(false);
    this.request.set(request);
    return new Promise((resolve) => (this.resolve = resolve));
  }

  answer(ok: boolean) {
    this.request.set(null);
    this.resolve?.(ok);
    this.resolve = undefined;
  }
}
