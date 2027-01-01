import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { Api } from '../core/api.service';
import { ConfirmService } from '../core/confirm.service';
import { Dish, Kitchen, Order, OrderStatus, STATUS_LABEL } from '../core/models';
import { Realtime } from '../core/realtime.service';
import { ToastService, errorText } from '../core/toast.service';

interface Stats { revenue: number; orders: number; average: number; topDishes: { dish: string; quantity: number }[] }
type Tab = 'orders' | 'menu' | 'profile' | 'numbers';

const blankDish = () => ({ _id: '', dishName: '', price: null as number | null, description: '', category: 'Mains', isVeg: true, image: '', calories: 0, protein: 0, carbs: 0, fats: 0 });

@Component({
  selector: 'app-kitchen',
  imports: [FormsModule, DatePipe],
  template: `
    <div class="wrap page">
      @if (error()) {
        <div class="empty"><h3>Couldn't load your kitchen</h3><p>{{ error() }}</p><button class="btn" (click)="load()">Try again</button></div>
      } @else if (loading()) {
        <div class="skeleton"></div>
      } @else {
        <div class="page-head row between">
          <div>
            <h1>{{ kitchen()?.name || 'Set up your kitchen' }}</h1>
            <p>{{ kitchen() ? kitchen()!.location : 'Tell people who you are. You can change all of this later.' }}</p>
          </div>
          @if (kitchen(); as k) {
            <button class="btn" [class.btn-primary]="k.isOpen === false" (click)="toggleOpen(k)">{{ k.isOpen === false ? 'Open for orders' : 'Pause orders' }}</button>
          }
        </div>

        @if (kitchen() && !kitchen()!.isApproved) {
          <p class="error notice">Your kitchen is waiting for approval. Add your menu now; customers will see it once approved.</p>
        }

        @if (kitchen()) {
          <div class="chips tabs" role="tablist">
            @for (t of tabs; track t.value) {
              <button type="button" role="tab" class="chip" [class.on]="tab() === t.value" [attr.aria-selected]="tab() === t.value" (click)="open(t.value)">
                {{ t.label }} @if (t.value === 'orders' && waiting()) { <span class="tag red">{{ waiting() }} new</span> }
              </button>
            }
          </div>
        }

        @if (kitchen() && tab() === 'orders') {
          <div class="columns">
            @for (col of columns(); track col.title) {
              <section>
                <h2>{{ col.title }} <span class="muted">{{ col.orders.length }}</span></h2>
                <div class="stack">
                  @for (o of col.orders; track o._id) {
                    <article class="ticket">
                      <div class="ticket-line strong"><span>#{{ o._id.slice(-6).toUpperCase() }} · {{ o.user?.name }}</span><span>{{ o.createdAt | date: 'h:mm a' }}</span></div>
                      <hr />
                      @for (i of o.items; track $index) { <div class="ticket-line"><span class="strong">{{ i.quantity }} × {{ i.dishName }}</span></div> }
                      <hr />
                      <div class="ticket-line"><span class="tag">{{ labels[o.status] }}</span><b>₹{{ o.subtotal ?? o.totalPrice }}</b></div>
                      @if (o.deliveryPartner) { <p class="muted small">Rider: {{ o.deliveryPartner.name }}</p> }
                      @if (o.status === 'pending') {
                        <div class="row actions">
                          <button class="btn btn-small btn-primary" (click)="move(o, 'preparing')">Accept and cook</button>
                          <button class="btn btn-small" (click)="reject(o)">Decline</button>
                        </div>
                      }
                    </article>
                  } @empty {
                    <p class="muted">{{ col.empty }}</p>
                  }
                </div>
              </section>
            }
          </div>
          @if (recent().length) {
            <section class="section">
              <h2>Recently finished</h2>
              <div class="card">
                @for (o of recent(); track o._id) {
                  <div class="ticket-line"><span>#{{ o._id.slice(-6).toUpperCase() }} · {{ o.user?.name }}</span><span>{{ labels[o.status] }} · ₹{{ o.subtotal ?? o.totalPrice }}</span></div>
                }
              </div>
            </section>
          }
        }

        @if (kitchen() && tab() === 'menu') {
          <div class="row between section-head"><h2>Menu · {{ menu().length }} {{ menu().length === 1 ? 'dish' : 'dishes' }}</h2><button class="btn btn-primary" (click)="edit()">Add a dish</button></div>

          @if (dish(); as d) {
            <form class="card stack editor" (ngSubmit)="saveDish()">
              <h3>{{ d._id ? 'Edit dish' : 'New dish' }}</h3>
              <div class="form-grid">
                <label class="field">Dish name<input class="input" name="dishName" required maxlength="80" [(ngModel)]="d.dishName" /></label>
                <label class="field">Price (₹)<input class="input" type="number" inputmode="numeric" name="price" required min="1" step="1" [(ngModel)]="d.price" /></label>
                <label class="field">Menu section<input class="input" name="category" maxlength="30" [(ngModel)]="d.category" /></label>
              </div>
              <label class="field">Description<textarea class="input" name="description" maxlength="300" [(ngModel)]="d.description"></textarea></label>
              <label class="field">Photo link <small>Optional. Must start with https://</small><input class="input" type="url" name="image" [(ngModel)]="d.image" /></label>
              <fieldset class="form-grid nutrition">
                <legend class="strong small">Per serving (0 if you don't know)</legend>
                <label class="field">kcal<input class="input" type="number" min="0" name="calories" [(ngModel)]="d.calories" /></label>
                <label class="field">Protein (g)<input class="input" type="number" min="0" name="protein" [(ngModel)]="d.protein" /></label>
                <label class="field">Carbs (g)<input class="input" type="number" min="0" name="carbs" [(ngModel)]="d.carbs" /></label>
                <label class="field">Fat (g)<input class="input" type="number" min="0" name="fats" [(ngModel)]="d.fats" /></label>
              </fieldset>
              <label class="check"><input type="checkbox" name="isVeg" [(ngModel)]="d.isVeg" /> Vegetarian</label>
              <div class="row">
                <button class="btn btn-primary" [disabled]="!d.dishName.trim() || !d.price || busy()">Save dish</button>
                <button type="button" class="btn" (click)="dish.set(null)">Close</button>
              </div>
            </form>
          }

          <div class="grid">
            @for (item of menu(); track item._id) {
              <article class="card stack" [class.off]="!item.isAvailable">
                <div class="row between">
                  <h3>{{ item.dishName }}</h3><b>₹{{ item.price }}</b>
                </div>
                <p class="muted small">{{ item.category || 'Mains' }} · {{ item.isAvailable ? 'On the menu' : 'Sold out' }}</p>
                <div class="row">
                  <button class="btn btn-small" (click)="toggleDish(item)">{{ item.isAvailable ? 'Mark sold out' : 'Back in stock' }}</button>
                  <button class="btn btn-small" (click)="edit(item)">Edit</button>
                  <button class="link" (click)="remove(item)">Delete</button>
                </div>
              </article>
            } @empty {
              <div class="empty"><h3>Your menu is empty</h3><p>Add your first dish so people can order.</p></div>
            }
          </div>
        }

        @if (!kitchen() || tab() === 'profile') {
          <form class="card stack narrow" (ngSubmit)="saveKitchen()">
            <div class="form-grid">
              <label class="field">Kitchen name<input class="input" name="name" required maxlength="80" [(ngModel)]="form.name" /></label>
              <label class="field">Area<input class="input" name="location" required maxlength="80" [(ngModel)]="form.location" /></label>
              <label class="field">Cuisines <small>Comma separated</small><input class="input" name="cuisine" [(ngModel)]="form.cuisine" /></label>
              <label class="field">Typical delivery time (minutes)<input class="input" type="number" name="deliveryMinutes" min="10" max="120" [(ngModel)]="form.deliveryMinutes" /></label>
            </div>
            <label class="field">One line about your food<textarea class="input" name="description" maxlength="300" [(ngModel)]="form.description"></textarea></label>
            <label class="field">Cover photo link <small>Optional. Must start with https://</small><input class="input" type="url" name="image" [(ngModel)]="form.image" /></label>
            <div><button class="btn btn-primary" [disabled]="!form.name.trim() || !form.location.trim() || busy()">{{ kitchen() ? 'Save changes' : 'Create kitchen' }}</button></div>
          </form>
        }

        @if (kitchen() && tab() === 'numbers') {
          @if (stats(); as s) {
            <div class="stats">
              <div class="card stat"><b>₹{{ s.revenue }}</b><span>Food sold, delivered orders</span></div>
              <div class="card stat"><b>{{ s.orders }}</b><span>Orders delivered</span></div>
              <div class="card stat"><b>₹{{ s.average }}</b><span>Average order</span></div>
              <div class="card stat"><b>{{ kitchen()!.rating ? '★ ' + kitchen()!.rating : '–' }}</b><span>{{ kitchen()!.ratingCount || 0 }} {{ kitchen()!.ratingCount === 1 ? 'rating' : 'ratings' }}</span></div>
            </div>
            <section class="card section stack">
              <h2>Best sellers</h2>
              @for (d of s.topDishes; track d.dish) {
                <div><div class="ticket-line"><span>{{ d.dish }}</span><b>{{ d.quantity }} sold</b></div><div class="bar"><i [style.width.%]="(d.quantity / s.topDishes[0].quantity) * 100"></i></div></div>
              } @empty {
                <p class="muted">Best sellers appear after your first delivered order.</p>
              }
            </section>
          } @else {
            <div class="skeleton"></div>
          }
        }
      }
    </div>
  `,
  styles: `
    .tabs { margin-bottom: 1.5rem; }
    .notice { margin-bottom: 1rem; }
    .columns { display: grid; gap: 1.5rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); align-items: start; }
    .columns h2 { margin-bottom: 0.75rem; }
    .actions { margin-top: 0.75rem; }
    .section-head, .editor { margin-bottom: 1.25rem; }
    .nutrition { border: 0; }
    .off { opacity: 0.65; }
  `
})
export class KitchenPage {
  private api = inject(Api);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly labels = STATUS_LABEL;
  readonly tabs: { value: Tab; label: string }[] = [
    { value: 'orders', label: 'Orders' }, { value: 'menu', label: 'Menu' }, { value: 'profile', label: 'Kitchen details' }, { value: 'numbers', label: 'Sales' }
  ];
  readonly tab = signal<Tab>('orders');
  readonly kitchen = signal<Kitchen | null>(null);
  readonly menu = signal<Dish[]>([]);
  readonly live = signal<Order[]>([]);
  readonly recent = signal<Order[]>([]);
  readonly stats = signal<Stats | null>(null);
  readonly dish = signal<ReturnType<typeof blankDish> | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');

  readonly waiting = computed(() => this.live().filter((o) => o.status === 'pending').length);
  readonly columns = computed(() => [
    { title: 'New', empty: 'New orders land here.', orders: this.live().filter((o) => o.status === 'pending') },
    { title: 'Cooking', empty: 'Nothing on the stove.', orders: this.live().filter((o) => o.status === 'preparing') },
    { title: 'Out for delivery', empty: 'No riders out.', orders: this.live().filter((o) => o.status === 'picked_up' || o.status === 'on_the_way') }
  ]);

  form = { name: '', location: '', cuisine: '', description: '', image: '', deliveryMinutes: 35 };

  constructor() {
    this.load();
    inject(Realtime).watch('order_updated').pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(() => this.loadOrders());
  }

  load() {
    this.error.set('');
    this.api.get<{ kitchen: Kitchen | null; menu: Dish[] }>('/kitchen').subscribe({
      next: ({ kitchen, menu }) => {
        this.menu.set(menu);
        this.setKitchen(kitchen);
        this.loading.set(false);
        this.loadOrders();
      },
      error: (err) => { this.error.set(errorText(err)); this.loading.set(false); }
    });
  }

  open(tab: Tab) {
    this.tab.set(tab);
    if (tab === 'numbers') this.api.get<Stats>('/kitchen/stats').subscribe({ next: (s) => this.stats.set(s), error: (e) => this.toast.error(e) });
  }

  private loadOrders() {
    if (!this.kitchen()) return;
    this.api.get<{ live: Order[]; recent: Order[] }>('/kitchen/orders').subscribe({
      next: ({ live, recent }) => { this.live.set(live); this.recent.set(recent); },
      error: (err) => this.toast.error(err)
    });
  }

  private setKitchen(k: Kitchen | null) {
    this.kitchen.set(k);
    if (k) {
      this.form = { name: k.name, location: k.location, cuisine: k.cuisine.join(', '), description: k.description ?? '', image: k.image ?? '', deliveryMinutes: k.deliveryMinutes ?? 35 };
    }
  }

  private run<T>(request: Observable<T>, then: (value: T) => void) {
    this.busy.set(true);
    request.subscribe({
      next: (value) => { this.busy.set(false); then(value); },
      error: (err) => { this.busy.set(false); this.toast.error(err); }
    });
  }

  saveKitchen() {
    const body = { ...this.form, cuisine: this.form.cuisine.split(',').map((c) => c.trim()).filter(Boolean).slice(0, 6) };
    const exists = !!this.kitchen();
    this.run(exists ? this.api.put<Kitchen>('/kitchen', body) : this.api.post<Kitchen>('/kitchen', body), (k) => {
      this.setKitchen(k);
      this.toast.show(exists ? 'Saved' : 'Kitchen created. Add your menu next.');
      if (!exists) this.tab.set('menu');
    });
  }

  toggleOpen(k: Kitchen) {
    this.run(this.api.put<Kitchen>('/kitchen', { isOpen: k.isOpen === false }), (updated) => this.setKitchen(updated));
  }

  move(order: Order, status: OrderStatus) {
    this.api.put(`/orders/${order._id}/status`, { status }).subscribe({
      next: () => this.loadOrders(),
      error: (err) => { this.toast.error(err); this.loadOrders(); }
    });
  }

  async reject(order: Order) {
    if (await this.confirm.ask({ title: 'Decline this order?', text: 'The customer will see it as cancelled.', yes: 'Decline order' })) this.move(order, 'cancelled');
  }

  edit(item?: Dish) {
    this.dish.set(item
      ? { ...blankDish(), _id: item._id, dishName: item.dishName, price: item.price, description: item.description ?? '', category: item.category || 'Mains', isVeg: !!item.isVeg, image: item.image ?? '', ...item.nutritionInfo }
      : blankDish());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  saveDish() {
    const { _id, calories, protein, carbs, fats, price, ...rest } = this.dish()!;
    const body = {
      ...rest,
      price: Number(price),
      category: rest.category.trim() || 'Mains',
      nutritionInfo: { calories: Number(calories) || 0, protein: Number(protein) || 0, carbs: Number(carbs) || 0, fats: Number(fats) || 0 }
    };
    this.run(_id ? this.api.put<Dish>(`/kitchen/menu/${_id}`, body) : this.api.post<Dish>('/kitchen/menu', body), (saved) => {
      this.menu.update((list) => (_id ? list.map((d) => (d._id === _id ? saved : d)) : [...list, saved]));
      this.dish.set(null);
      this.toast.show(`${saved.dishName} saved`);
    });
  }

  toggleDish(item: Dish) {
    this.run(this.api.put<Dish>(`/kitchen/menu/${item._id}`, { isAvailable: !item.isAvailable }), (saved) =>
      this.menu.update((list) => list.map((d) => (d._id === saved._id ? saved : d))));
  }

  async remove(item: Dish) {
    if (!(await this.confirm.ask({ title: `Delete ${item.dishName}?`, text: 'This removes it from your menu for good. To pause it, mark it sold out instead.', yes: 'Delete dish' }))) return;
    this.run(this.api.delete(`/kitchen/menu/${item._id}`), () => this.menu.update((list) => list.filter((d) => d._id !== item._id)));
  }
}
