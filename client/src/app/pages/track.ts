import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { ConfirmService } from '../core/confirm.service';
import { Order, OrderStatus, STATUS_LABEL } from '../core/models';
import { Realtime } from '../core/realtime.service';
import { ToastService, errorText } from '../core/toast.service';

const STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending', label: 'Order placed' },
  { key: 'preparing', label: 'Kitchen is cooking' },
  { key: 'picked_up', label: 'Rider picked it up' },
  { key: 'on_the_way', label: 'On the way to you' },
  { key: 'delivered', label: 'Delivered' }
];

@Component({
  selector: 'app-track',
  imports: [RouterLink, DatePipe],
  template: `
    <div class="wrap page box">
      <a class="link" routerLink="/orders">← Your orders</a>
      @if (error()) {
        <div class="empty section"><h3>Couldn't open this order</h3><p>{{ error() }}</p></div>
      } @else if (!order()) {
        <div class="skeleton section"></div>
      } @else {
        @let o = order()!;
        <div class="page-head section">
          <h1 aria-live="polite">{{ labels[o.status] }}</h1>
          <p>{{ o.restaurant?.name }} · Order #{{ o._id.slice(-6).toUpperCase() }}</p>
        </div>

        <div class="ticket">
          @if (o.status === 'cancelled') {
            <p class="error">This order was cancelled. Any points or meal credit used were returned.</p>
          } @else {
            <ol class="steps">
              @for (step of steps; track step.key; let i = $index) {
                <li [class.done]="i <= reached(o)" [class.now]="i === reached(o) && o.status !== 'delivered'">
                  <span class="dot" aria-hidden="true"></span>
                  <span>{{ step.label }}</span>
                  <time class="muted small">{{ timeOf(o, step.key) | date: 'h:mm a' }}</time>
                </li>
              }
            </ol>
          }
          @if (o.deliveryPartner; as rider) {
            <p class="tag green">Your rider: {{ rider.name }}@if (rider.phone) { · <a [href]="'tel:' + rider.phone">{{ rider.phone }}</a> }</p>
          }
          <hr />
          @for (i of o.items; track $index) {
            <div class="ticket-line"><span>{{ i.quantity }} × {{ i.dishName }}</span><span>₹{{ i.price * i.quantity }}</span></div>
          }
          <hr />
          @if (o.deliveryFee) { <div class="ticket-line"><span>Delivery</span><span>₹{{ o.deliveryFee }}</span></div> }
          @if (o.mealCredit) { <div class="ticket-line"><span>Meal credit</span><span>−₹{{ o.mealCredit }}</span></div> }
          @if (o.pointsUsed) { <div class="ticket-line"><span>Points</span><span>−₹{{ o.pointsUsed }}</span></div> }
          <div class="ticket-line ticket-total"><span>{{ o.status === 'delivered' ? 'Paid' : 'To pay' }}</span><span>₹{{ o.totalPrice }}</span></div>
          <p class="muted small">Delivering to {{ o.deliveryAddress }}</p>
        </div>

        @if (o.isMine && o.status === 'pending') {
          <div class="section"><button class="btn btn-block" (click)="cancel()" [disabled]="busy()">Cancel order</button></div>
        }

        @if (o.isMine && o.status === 'delivered') {
          <div class="card section stack">
            @if (o.review?.rating) {
              <h3>You rated this {{ '★★★★★'.slice(0, o.review!.rating) }}</h3>
              @if (o.review!.comment) { <p class="muted">{{ o.review!.comment }}</p> }
            } @else {
              <h3>How was it?</h3>
              <div class="stars" role="group" aria-label="Rating">
                @for (n of [1, 2, 3, 4, 5]; track n) {
                  <button type="button" [class.on]="n <= rating()" [attr.aria-pressed]="n === rating()" [attr.aria-label]="n + ' stars'" (click)="rating.set(n)">★</button>
                }
              </div>
              <label class="field">Anything to add?<textarea class="input" maxlength="400" (input)="comment = $any($event.target).value"></textarea></label>
              <button class="btn btn-primary" (click)="review()" [disabled]="!rating() || busy()">Send rating</button>
            }
          </div>
        }
      }
    </div>
  `,
  styles: `
    .box { max-width: 560px; }
    .steps { list-style: none; }
    .steps li { display: grid; grid-template-columns: 20px 1fr auto; gap: 0.9rem; align-items: center; position: relative; padding-block: 0.65rem; color: var(--ink-soft); }
    .steps li:not(:last-child)::after { content: ''; position: absolute; left: 9px; top: calc(50% + 10px); height: calc(100% - 20px); border-left: 2px dashed var(--line); }
    .steps li.done { color: var(--ink); font-weight: 700; }
    .steps li.done::after { border-color: var(--leaf) !important; border-left-style: solid !important; }
    .dot { width: 20px; height: 20px; border-radius: 50%; border: 2px solid var(--line); background: var(--card); }
    .done .dot { background: var(--leaf); border-color: var(--leaf); }
    .now .dot { background: var(--turmeric); border-color: var(--ink); animation: pulse 1.6s ease-in-out infinite; }
    @keyframes pulse { 50% { box-shadow: 0 0 0 7px rgb(244 178 35 / 0.3); } }
    .stars button { background: none; border: 0; font-size: 2.2rem; width: 46px; color: var(--line); }
    .stars button.on { color: var(--turmeric); }
  `
})
export class TrackPage {
  readonly id = input.required<string>();

  private api = inject(Api);
  private auth = inject(AuthService);
  private realtime = inject(Realtime);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly steps = STEPS;
  readonly labels = STATUS_LABEL;
  readonly order = signal<Order | null>(null);
  readonly error = signal('');
  readonly rating = signal(0);
  readonly busy = signal(false);
  comment = '';

  constructor() {
    effect((onCleanup) => {
      const id = this.id();
      untracked(() => {
        this.order.set(null);
        this.load();
        const live = this.realtime
          .watch('order_updated', { join: 'join_order', leave: 'leave_order', id })
          .subscribe(() => this.load());
        onCleanup(() => live.unsubscribe());
      });
    });
  }

  load() {
    this.api.get<Order>(`/orders/${this.id()}`).subscribe({
      next: (o) => this.order.set(o),
      error: (err) => { if (!this.order()) this.error.set(errorText(err)); }
    });
  }

  reached(o: Order) {
    return STEPS.findIndex((s) => s.key === o.status);
  }

  timeOf(o: Order, status: OrderStatus) {
    return o.statusHistory?.find((h) => h.status === status)?.at;
  }

  async cancel() {
    if (!(await this.confirm.ask({ title: 'Cancel this order?', text: 'Points and meal credits you used will come back.', yes: 'Cancel order', no: 'Keep it' }))) return;
    this.busy.set(true);
    this.api.put(`/orders/${this.id()}/cancel`).subscribe({
      next: () => { this.busy.set(false); this.load(); this.auth.refresh().subscribe({ error: () => {} }); },
      error: (err) => { this.busy.set(false); this.toast.error(err); this.load(); }
    });
  }

  review() {
    this.busy.set(true);
    this.api.post(`/orders/${this.id()}/review`, { rating: this.rating(), comment: this.comment }).subscribe({
      next: () => { this.busy.set(false); this.toast.show('Thanks for the rating'); this.load(); },
      error: (err) => { this.busy.set(false); this.toast.error(err); }
    });
  }
}
