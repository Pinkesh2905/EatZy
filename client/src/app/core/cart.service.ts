import { Injectable, computed, signal } from '@angular/core';

export interface CartLine { _id: string; dishName: string; price: number; quantity: number; isVeg?: boolean }
export interface Cart { restaurant: { _id: string; name: string } | null; lines: CartLine[] }
type Dishish = { _id: string; dishName: string; price: number; isVeg?: boolean };

const KEY = 'eatzy_cart';
const EMPTY: Cart = { restaurant: null, lines: [] };

@Injectable({ providedIn: 'root' })
export class CartService {
  readonly cart = signal<Cart>(this.restore());
  /** Set when someone adds from a second kitchen and we need to ask first. */
  readonly conflict = signal<{ restaurant: { _id: string; name: string }; lines: CartLine[] } | null>(null);

  readonly lines = computed(() => this.cart().lines);
  readonly count = computed(() => this.lines().reduce((n, l) => n + l.quantity, 0));
  readonly subtotal = computed(() => this.lines().reduce((n, l) => n + l.price * l.quantity, 0));

  /** Every change goes through here so it is saved at once, even if the page is closed next. */
  private write(cart: Cart) {
    this.cart.set(cart);
    localStorage.setItem(KEY, JSON.stringify(cart));
  }

  quantityOf(id: string) {
    return this.lines().find((l) => l._id === id)?.quantity ?? 0;
  }

  add(restaurant: { _id: string; name: string }, dish: Dishish) {
    const current = this.cart();
    const line = { _id: dish._id, dishName: dish.dishName, price: dish.price, isVeg: dish.isVeg, quantity: 1 };
    if (current.restaurant && current.restaurant._id !== restaurant._id && current.lines.length) {
      this.conflict.set({ restaurant: { _id: restaurant._id, name: restaurant.name }, lines: [line] });
      return;
    }
    const exists = current.lines.some((l) => l._id === dish._id);
    this.write({
      restaurant: { _id: restaurant._id, name: restaurant.name },
      lines: exists
        ? current.lines.map((l) => (l._id === dish._id ? { ...l, quantity: Math.min(20, l.quantity + 1) } : l))
        : [...current.lines, line]
    });
  }

  /** Replace the whole cart, used by "order again". */
  fill(restaurant: { _id: string; name: string }, lines: CartLine[]) {
    this.write({ restaurant, lines });
  }

  setQuantity(id: string, quantity: number) {
    const current = this.cart();
    const lines = quantity <= 0
      ? current.lines.filter((l) => l._id !== id)
      : current.lines.map((l) => (l._id === id ? { ...l, quantity: Math.min(20, quantity) } : l));
    this.write(lines.length ? { ...current, lines } : EMPTY);
  }

  resolveConflict(replace: boolean) {
    const pending = this.conflict();
    if (replace && pending) this.write(pending);
    this.conflict.set(null);
  }

  clear() {
    this.write(EMPTY);
  }

  private restore(): Cart {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      return Array.isArray(saved?.lines) ? saved : EMPTY;
    } catch {
      return EMPTY;
    }
  }
}
