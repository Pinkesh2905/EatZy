import { Injectable, signal } from '@angular/core';

export const errorText = (err: any): string =>
  err?.error?.message || (err?.status === 0 ? "Can't reach the server. Check your connection and try again." : 'Something went wrong. Please try again.');

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly items = signal<{ id: number; text: string; bad: boolean }[]>([]);
  private next = 0;

  show(text: string, bad = false) {
    const id = ++this.next;
    this.items.update((list) => [...list.slice(-2), { id, text, bad }]);
    setTimeout(() => this.items.update((list) => list.filter((t) => t.id !== id)), bad ? 6000 : 3500);
  }

  error(err: any) {
    this.show(errorText(err), true);
  }
}
