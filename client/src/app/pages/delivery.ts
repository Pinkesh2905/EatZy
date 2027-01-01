import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Api } from '../core/api.service';
import { Order, OrderStatus, STATUS_LABEL } from '../core/models';
import { Realtime } from '../core/realtime.service';
import { ToastService, errorText } from '../core/toast.service';

interface Dashboard {
  isOnline: boolean;
  active: Order[];
  available: Order[];
  stats: { today: number; total: number; earningsToday: number; earningsTotal: number; payout: number };
}

const NEXT: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  preparing: { status: 'picked_up', label: 'I have picked it up' },
  picked_up: { status: 'on_the_way', label: 'Start delivery' },
  on_the_way: { status: 'delivered', label: 'Delivered and paid' }
};

@Component({
  selector: 'app-delivery',
  template: `
    <div class="wrap page narrow">
      @if (error()) {
        <div class="empty"><h3>Couldn't load deliveries</h3><p>{{ error() }}</p><button class="btn" (click)="load()">Try again</button></div>
      } @else if (!data()) {
        <div class="skeleton"></div>
      } @else {
        @let d = data()!;
        <div class="page-head row between">
          <div><h1>Deliveries</h1><p>{{ d.isOnline ? 'You are online. New jobs appear below.' : 'You are offline.' }}</p></div>
          <button class="btn" [class.btn-primary]="!d.isOnline" (click)="online(!d.isOnline)" [disabled]="busy()">{{ d.isOnline ? 'Go offline' : 'Go online' }}</button>
        </div>
        <div class="stats">
          <div class="card stat"><b>{{ d.stats.today }}</b><span>Delivered today</span></div>
          <div class="card stat"><b>₹{{ d.stats.earningsToday }}</b><span>Earned today</span></div>
          <div class="card stat"><b>₹{{ d.stats.earningsTotal }}</b><span>Earned in total</span></div>
        </div>

        @if (d.active.length) {
          <section class="section stack">
            <h2>Your current job</h2>
            @for (o of d.active; track o._id) {
              <article class="ticket">
                <div class="ticket-line strong"><span>Pick up</span><span>{{ labels[o.status] }}</span></div>
                <p>{{ o.restaurant?.name }}, {{ o.restaurant?.location }}</p>
                <hr />
                <p class="strong">Drop off</p>
                <p>{{ o.user?.name }} · {{ o.deliveryAddress }}</p>
                @if (o.user?.phone) { <p><a class="link" [href]="'tel:' + o.user.phone">Call {{ o.user.phone }}</a></p> }
                <hr />
                <div class="ticket-line ticket-total"><span>Collect</span><span>₹{{ o.totalPrice }}</span></div>
                @if (next[o.status]; as step) {
                  <button class="btn btn-primary btn-block go" (click)="move(o, step.status)" [disabled]="busy()">{{ step.label }}</button>
                }
              </article>
            }
          </section>
        }

        <section class="section stack">
          <h2>Ready to collect</h2>
          @for (o of d.available; track o._id) {
            <article class="card row between">
              <div>
                <h3>{{ o.restaurant?.name }}</h3>
                <p class="muted small">{{ o.restaurant?.location }} · {{ o.items.length }} {{ o.items.length === 1 ? 'dish' : 'dishes' }} · you earn ₹{{ d.stats.payout }}</p>
              </div>
              <button class="btn btn-primary" (click)="accept(o)" [disabled]="busy()">Accept</button>
            </article>
          } @empty {
            <div class="empty"><p>{{ d.isOnline ? 'No jobs waiting. This list updates by itself.' : 'Go online to see jobs.' }}</p></div>
          }
        </section>
      }
    </div>
  `,
  styles: `.go { margin-top: 0.75rem; }`
})
export class DeliveryPage {
  private api = inject(Api);
  private toast = inject(ToastService);

  readonly labels = STATUS_LABEL;
  readonly next = NEXT;
  readonly data = signal<Dashboard | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);

  constructor() {
    this.load();
    const realtime = inject(Realtime);
    const done = inject(DestroyRef);
    realtime.watch('queue_changed').pipe(takeUntilDestroyed(done)).subscribe(() => this.load());
  }

  load() {
    this.error.set('');
    this.api.get<Dashboard>('/delivery/dashboard').subscribe({
      next: (d) => this.data.set(d),
      error: (err) => (this.data() ? this.toast.error(err) : this.error.set(errorText(err)))
    });
  }

  private act(request: ReturnType<Api['put']>) {
    this.busy.set(true);
    request.subscribe({
      next: () => { this.busy.set(false); this.load(); },
      error: (err) => { this.busy.set(false); this.toast.error(err); this.load(); }
    });
  }

  online(isOnline: boolean) {
    this.act(this.api.put('/delivery/status', { isOnline }));
  }

  accept(order: Order) {
    this.act(this.api.post(`/delivery/orders/${order._id}/accept`));
  }

  move(order: Order, status: OrderStatus) {
    this.act(this.api.put(`/orders/${order._id}/status`, { status }));
  }
}
