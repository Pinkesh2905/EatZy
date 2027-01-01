import { Component, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { Api } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { CartService } from '../core/cart.service';
import { ConfirmService } from '../core/confirm.service';
import { Order, Quote } from '../core/models';
import { errorText } from '../core/toast.service';
import { Stepper } from '../shared/stepper';

@Component({
  selector: 'app-cart',
  imports: [RouterLink, Stepper],
  template: `
    <div class="wrap page">
      <div class="page-head">
        <h1>Your cart</h1>
        @if (cart.cart().restaurant; as r) { <p>From <a [routerLink]="['/restaurant', r._id]">{{ r.name }}</a></p> }
      </div>

      @if (!cart.lines().length) {
        <div class="empty">
          <h3>Nothing in the tiffin yet</h3>
          <p>Pick a kitchen and add a dish or two.</p>
          <a class="btn btn-primary" routerLink="/home">Browse kitchens</a>
        </div>
      } @else {
        <div class="split">
          <div class="stack">
            <div class="card">
              @for (l of cart.lines(); track l._id) {
                <div class="line">
                  <div>
                    <p class="strong">{{ l.dishName }}</p>
                    <p class="muted small">₹{{ l.price }} each</p>
                  </div>
                  <app-stepper [value]="l.quantity" [label]="l.dishName" (changed)="cart.setQuantity(l._id, $event)" />
                </div>
              }
              <button class="link" (click)="empty()">Empty cart</button>
            </div>

            @if (auth.currentUser(); as user) {
              <div class="card stack">
                <label class="field">Deliver to
                  <textarea class="input" name="address" maxlength="300" placeholder="Flat, building, street, landmark"
                            [value]="address()" (input)="address.set($any($event.target).value)"></textarea>
                </label>
                @if ((quote()?.pointsBalance ?? user.rewardPoints ?? 0) > 0) {
                  <label class="check"><input type="checkbox" [checked]="usePoints()" (change)="usePoints.set(!usePoints())" />
                    <span>Use reward points <span class="muted small">(you have {{ quote()?.pointsBalance ?? user.rewardPoints }}; covers up to 20% of the food)</span></span>
                  </label>
                }
                @if (quote()?.mealsLeft) {
                  <label class="check"><input type="checkbox" [checked]="useMeal()" (change)="useMeal.set(!useMeal())" />
                    <span>Use a meal credit <span class="muted small">({{ quote()!.mealsLeft }} left, worth up to ₹300)</span></span>
                  </label>
                }
              </div>
            }
          </div>

          <aside class="sticky">
            <div class="ticket">
              <h2>Bill</h2>
              <hr />
              <div class="ticket-line"><span>Food</span><span>₹{{ quote()?.subtotal ?? cart.subtotal() }}</span></div>
              @if (quote(); as q) {
                <div class="ticket-line"><span>Delivery</span><span>{{ q.deliveryFee ? '₹' + q.deliveryFee : 'Free' }}</span></div>
                @if (q.mealCredit) { <div class="ticket-line"><span>Meal credit</span><span>−₹{{ q.mealCredit }}</span></div> }
                @if (q.pointsUsed) { <div class="ticket-line"><span>Points</span><span>−₹{{ q.pointsUsed }}</span></div> }
                <hr />
                <div class="ticket-line ticket-total"><span>To pay</span><span>₹{{ q.totalPrice }}</span></div>
                <p class="muted small">Pay at the door. You'll earn {{ q.pointsToEarn }} points when it arrives.</p>
                @if (q.deliveryFee) { <p class="tag">Add ₹{{ q.freeDeliveryFrom - q.subtotal }} more for free delivery</p> }
              }
              <hr />
              @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
              @if (auth.isLoggedIn()) {
                <button class="btn btn-primary btn-block" (click)="order()" [disabled]="placing() || !quote()">
                  {{ placing() ? 'Sending to the kitchen…' : 'Place order' }}
                </button>
              } @else {
                <a class="btn btn-primary btn-block" routerLink="/login" [queryParams]="{ returnUrl: '/cart' }">Sign in to order</a>
              }
            </div>
          </aside>
        </div>
      }
    </div>
  `,
  styles: `
    .line { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding-block: 0.8rem; border-bottom: 2px dashed var(--line); }
    .ticket .tag { margin-top: 0.5rem; }
    .ticket .error { margin-bottom: 0.75rem; }
  `
})
export class CartPage {
  cart = inject(CartService);
  auth = inject(AuthService);
  private api = inject(Api);
  private router = inject(Router);
  private confirm = inject(ConfirmService);

  readonly address = signal(this.auth.currentUser()?.address ?? '');
  readonly usePoints = signal(false);
  readonly useMeal = signal(false);
  readonly quote = signal<Quote | null>(null);
  readonly error = signal('');
  readonly placing = signal(false);
  private pending?: Subscription;

  constructor() {
    // Ask the server for the bill whenever the cart or the discounts change.
    effect(() => {
      const body = this.body();
      untracked(() => {
        this.pending?.unsubscribe();
        this.quote.set(null);
        this.error.set('');
        if (!this.auth.isLoggedIn() || !body.items.length) return;
        this.pending = this.api.post<Quote>('/orders/quote', body).subscribe({
          next: (q) => this.quote.set(q),
          error: (err) => this.error.set(errorText(err))
        });
      });
    });
  }

  private body() {
    return {
      restaurant: this.cart.cart().restaurant?._id,
      items: this.cart.lines().map((l) => ({ menuItem: l._id, quantity: l.quantity })),
      usePoints: this.usePoints(),
      useMealCredit: this.useMeal()
    };
  }

  async empty() {
    if (await this.confirm.ask({ title: 'Empty your cart?', text: 'All dishes in it will be removed.', yes: 'Empty cart' })) this.cart.clear();
  }

  order() {
    const deliveryAddress = this.address().trim();
    if (!deliveryAddress) {
      this.error.set('Add a delivery address first.');
      return;
    }
    this.placing.set(true);
    this.error.set('');
    this.api.post<Order>('/orders', { ...this.body(), deliveryAddress }).subscribe({
      next: (order) => {
        if (!this.auth.currentUser()?.address) this.auth.updateProfile({ address: deliveryAddress }).subscribe({ error: () => {} });
        this.cart.clear();
        this.auth.refresh().subscribe({ error: () => {} });
        this.router.navigate(['/track', order._id]);
      },
      error: (err) => {
        this.placing.set(false);
        this.error.set(errorText(err));
      }
    });
  }
}
