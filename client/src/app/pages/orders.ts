import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../core/api.service';
import { CartService } from '../core/cart.service';
import { Order, STATUS_LABEL } from '../core/models';
import { Realtime } from '../core/realtime.service';
import { errorText } from '../core/toast.service';

@Component({
  selector: 'app-orders',
  imports: [RouterLink, DatePipe],
  template: `
    <div class="wrap page narrow">
      <div class="page-head"><h1>Your orders</h1></div>
      @if (error()) {
        <div class="empty"><h3>Couldn't load your orders</h3><p>{{ error() }}</p><button class="btn" (click)="load()">Try again</button></div>
      } @else if (!orders()) {
        <div class="skeleton"></div>
      } @else {
        <div class="stack">
          @for (o of orders(); track o._id) {
            <article class="card stack">
              <div class="row between">
                <h3>{{ o.restaurant?.name || 'Kitchen no longer listed' }}</h3>
                <span class="tag" [class.green]="o.status === 'delivered'" [class.red]="o.status === 'cancelled'">{{ labels[o.status] }}</span>
              </div>
              <p class="muted small">{{ o.createdAt | date: 'd MMM y, h:mm a' }}</p>
              <p>@for (i of o.items; track $index; let last = $last) {{{ i.quantity }} × {{ i.dishName }}@if (!last) {, }}</p>
              <div class="row between">
                <b>₹{{ o.totalPrice }}</b>
                <div class="row">
                  @if (canRepeat(o)) { <button class="btn btn-small" (click)="again(o)">Order again</button> }
                  <a class="btn btn-small" [class.btn-primary]="live(o)" [routerLink]="['/track', o._id]">
                    {{ live(o) ? 'Track' : o.status === 'delivered' && !o.review?.rating ? 'Rate it' : 'Details' }}
                  </a>
                </div>
              </div>
            </article>
          } @empty {
            <div class="empty"><h3>No orders yet</h3><p>Your first one will show up here.</p><a class="btn btn-primary" routerLink="/home">Browse kitchens</a></div>
          }
        </div>
      }
    </div>
  `
})
export class OrdersPage {
  private api = inject(Api);
  private cart = inject(CartService);
  private router = inject(Router);

  readonly labels = STATUS_LABEL;
  readonly orders = signal<Order[] | null>(null);
  readonly error = signal('');

  constructor() {
    this.load();
    inject(Realtime).watch('order_updated').pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(() => this.load());
  }

  load() {
    this.error.set('');
    this.api.get<Order[]>('/orders/myorders').subscribe({
      next: (o) => this.orders.set(o),
      error: (err) => this.error.set(errorText(err))
    });
  }

  live(o: Order) {
    return o.status !== 'delivered' && o.status !== 'cancelled';
  }

  canRepeat(o: Order) {
    return !this.live(o) && !!o.restaurant && o.items.every((i) => i.menuItem);
  }

  again(o: Order) {
    this.cart.fill(
      { _id: o.restaurant._id, name: o.restaurant.name },
      o.items.map((i) => ({ _id: i.menuItem!, dishName: i.dishName, price: i.price, quantity: i.quantity }))
    );
    this.router.navigate(['/cart']);
  }
}
