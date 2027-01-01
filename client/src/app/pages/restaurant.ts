import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { CartService } from '../core/cart.service';
import { Dish, GroupOrder, Kitchen } from '../core/models';
import { ToastService, errorText } from '../core/toast.service';
import { DishRow } from '../shared/dish-row';
import { FoodImage } from '../shared/food-image';

interface Review { name: string; rating: number; comment?: string; at: string }

@Component({
  selector: 'app-restaurant',
  imports: [RouterLink, DishRow, FoodImage, DatePipe],
  template: `
    <div class="wrap page">
      <a class="link" routerLink="/home">← All kitchens</a>
      @if (error()) {
        <div class="empty section"><h3>This menu isn't available</h3><p>{{ error() }}</p><a class="btn" routerLink="/home">Browse kitchens</a></div>
      } @else if (!kitchen()) {
        <div class="skeleton section"></div>
      } @else {
        @let k = kitchen()!;
        <header class="card head rise">
          <app-food-image [src]="k.image" [name]="k.name" />
          <div class="stack">
            @if (k.providerType === 'home_chef') { <span class="tag">Home kitchen · cooked by {{ k.owner?.name }}</span> }
            <h1>{{ k.name }}</h1>
            @if (k.description) { <p class="muted">{{ k.description }}</p> }
            <p class="strong">
              {{ k.rating ? '★ ' + k.rating : 'New' }}@if (k.ratingCount) { ({{ k.ratingCount }}) }
              · {{ k.deliveryMinutes || 35 }} min · {{ k.location }} · {{ k.cuisine.join(', ') }}
            </p>
            @if (k.isOpen === false) {
              <p class="error">This kitchen is closed right now. You can look, but not order.</p>
            } @else {
              <div class="row"><button class="btn" (click)="startGroup()" [disabled]="starting()">Order together with friends</button></div>
            }
          </div>
        </header>

        <div class="split section">
          <div>
            <div class="row between">
              <div class="chips" role="group" aria-label="Menu section">
                <button type="button" class="chip" [class.on]="!category()" (click)="category.set('')">Full menu</button>
                @for (c of categories(); track c) {
                  <button type="button" class="chip" [class.on]="category() === c" (click)="category.set(c)">{{ c }}</button>
                }
              </div>
              <label class="check small strong"><input type="checkbox" [checked]="vegOnly()" (change)="vegOnly.set(!vegOnly())" /> Veg only</label>
            </div>

            @for (group of sections(); track group.name) {
              <section class="section">
                <h2>{{ group.name }}</h2>
                @for (dish of group.dishes; track dish._id) {
                  <app-dish-row [dish]="k.isOpen === false ? closed(dish) : dish" [quantity]="inCart(dish._id)" (changed)="change(dish, $event)" />
                }
              </section>
            } @empty {
              <div class="empty section"><h3>No dishes here</h3><p>{{ vegOnly() ? 'Nothing is marked vegetarian in this section.' : 'This kitchen has not added dishes yet.' }}</p></div>
            }

            @if (reviews().length) {
              <section class="section">
                <h2>What people said</h2>
                <div class="grid reviews">
                  @for (r of reviews(); track $index) {
                    <figure class="card">
                      <p class="strong">{{ '★★★★★'.slice(0, r.rating) }}</p>
                      @if (r.comment) { <blockquote>{{ r.comment }}</blockquote> }
                      <figcaption class="muted small">{{ r.name }} · {{ r.at | date: 'd MMM' }}</figcaption>
                    </figure>
                  }
                </div>
              </section>
            }
          </div>

          <aside class="sticky side">
            <div class="ticket">
              <h2>Your order</h2>
              <hr />
              @if (mine()) {
                @for (l of cart.lines(); track l._id) {
                  <div class="ticket-line"><span>{{ l.quantity }} × {{ l.dishName }}</span><span>₹{{ l.price * l.quantity }}</span></div>
                }
                <hr />
                <div class="ticket-line ticket-total"><span>Food</span><span>₹{{ cart.subtotal() }}</span></div>
                <a class="btn btn-primary btn-block" routerLink="/cart">Review and order</a>
              } @else {
                <p class="muted">Add a dish and it shows up here.</p>
              }
            </div>
          </aside>
        </div>
      }
    </div>

    @if (mine()) {
      <a class="btn btn-primary float" routerLink="/cart">View cart · {{ cart.count() }} · ₹{{ cart.subtotal() }}</a>
    }
  `,
  styles: `
    .head { display: grid; grid-template-columns: minmax(0, 380px) 1fr; gap: 1.5rem; margin-top: 0.75rem; align-items: center; }
    .head app-food-image { border-radius: 12px; }
    .head .tag { align-self: flex-start; }
    .reviews { margin-top: 1rem; }
    blockquote { margin-block: 0.4rem; }
    .float { display: none; }
    @media (max-width: 880px) {
      .head { grid-template-columns: 1fr; }
      .side { display: none; }
      .float { display: flex; position: fixed; z-index: 15; left: 1rem; right: 1rem; bottom: calc(4.75rem + env(safe-area-inset-bottom)); }
    }
  `
})
export class RestaurantPage {
  readonly id = input.required<string>();

  private api = inject(Api);
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  cart = inject(CartService);

  readonly kitchen = signal<Kitchen | null>(null);
  readonly menu = signal<Dish[]>([]);
  readonly reviews = signal<Review[]>([]);
  readonly error = signal('');
  readonly category = signal('');
  readonly vegOnly = signal(false);
  readonly starting = signal(false);

  readonly categories = computed(() => [...new Set(this.menu().map((d) => d.category || 'Mains'))]);
  readonly sections = computed(() => {
    const dishes = this.menu().filter((d) => !this.vegOnly() || d.isVeg);
    return this.categories()
      .filter((c) => !this.category() || c === this.category())
      .map((name) => ({ name, dishes: dishes.filter((d) => (d.category || 'Mains') === name) }))
      .filter((s) => s.dishes.length);
  });
  /** True when the cart holds dishes from this kitchen. */
  readonly mine = computed(() => this.cart.cart().restaurant?._id === this.id() && this.cart.count() > 0);

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.kitchen.set(null);
        this.error.set('');
        this.api.get<{ restaurant: Kitchen; menu: Dish[]; reviews: Review[] }>(`/restaurants/${id}`).subscribe({
          next: (data) => {
            this.menu.set(data.menu);
            this.reviews.set(data.reviews);
            this.kitchen.set(data.restaurant);
          },
          error: (err) => this.error.set(errorText(err))
        });
      });
    });
  }

  inCart(id: string) {
    return this.cart.quantityOf(id);
  }

  closed(dish: Dish): Dish {
    return { ...dish, isAvailable: false };
  }

  change(dish: Dish, quantity: number) {
    if (this.cart.quantityOf(dish._id)) this.cart.setQuantity(dish._id, quantity);
    else if (quantity > 0) this.cart.add(this.kitchen()!, dish);
  }

  startGroup() {
    if (!this.auth.isLoggedIn()) {
      this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.starting.set(true);
    this.api.post<GroupOrder>('/group-orders', { restaurantId: this.id() }).subscribe({
      next: (group) => this.router.navigate(['/group', group.code]),
      error: (err) => { this.starting.set(false); this.toast.error(err); }
    });
  }
}
