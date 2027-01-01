import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { Dish, GroupOrder, Order, OrderItem } from '../core/models';
import { Realtime } from '../core/realtime.service';
import { ToastService, errorText } from '../core/toast.service';
import { DishRow } from '../shared/dish-row';

const sum = (items: OrderItem[]) => items.reduce((n, i) => n + i.price * i.quantity, 0);

@Component({
  selector: 'app-group',
  imports: [RouterLink, DishRow],
  template: `
    <div class="wrap page">
      @if (error()) {
        <div class="empty"><h3>Couldn't open this group order</h3><p>{{ error() }}</p><a class="btn" routerLink="/home">Browse kitchens</a></div>
      } @else if (!group()) {
        <div class="skeleton"></div>
      } @else {
        @let g = group()!;
        <div class="page-head row between">
          <div>
            <h1>Group order</h1>
            <p>From <b>{{ g.restaurant.name }}</b>, started by {{ g.host.name }}. Code <b>{{ g.code }}</b></p>
          </div>
          @if (g.status === 'active') { <button class="btn" (click)="share()">Copy invite link</button> }
        </div>

        <div class="split">
          <div>
            @if (g.status === 'active') {
              <h2>Pick your plate</h2>
              @for (dish of menu(); track dish._id) {
                <app-dish-row [dish]="dish" [quantity]="myQuantity(dish._id)" (changed)="setQuantity(dish._id, $event)" />
              }
            } @else {
              <div class="empty">
                <h3>This order has been placed</h3>
                @if (isHost() && g.order) { <p>Follow it from here.</p><a class="btn btn-primary" [routerLink]="['/track', g.order]">Track order</a> }
                @else { <p>{{ g.host.name }} will get it delivered.</p> }
              </div>
            }
          </div>

          <aside class="sticky">
            <div class="ticket">
              <h2>Everyone's plates</h2>
              <hr />
              @for (m of g.members; track m.user._id) {
                <div class="ticket-line strong"><span>{{ m.user.name }}</span><span>₹{{ total(m.items) }}</span></div>
                @for (i of m.items; track i.menuItem) {
                  <div class="ticket-line muted small"><span>{{ i.quantity }} × {{ i.dishName }}</span></div>
                } @empty {
                  <p class="muted small">Still deciding</p>
                }
              }
              <hr />
              <div class="ticket-line ticket-total"><span>Food</span><span>₹{{ grand() }}</span></div>
              @if (g.status === 'active') {
                @if (isHost()) {
                  <label class="field">Deliver to
                    <textarea class="input" maxlength="300" [value]="address()" (input)="address.set($any($event.target).value)"></textarea>
                  </label>
                  <button class="btn btn-primary btn-block place" (click)="checkout()" [disabled]="!grand() || !address().trim() || busy()">Place group order</button>
                  <p class="muted small">Small orders carry a delivery fee. Pay at the door.</p>
                } @else {
                  <p class="muted">{{ g.host.name }} places the order when everyone is ready.</p>
                }
              }
            </div>
          </aside>
        </div>
      }
    </div>
  `,
  styles: `.place { margin-top: 0.75rem; margin-bottom: 0.5rem; }`
})
export class GroupPage {
  readonly code = input.required<string>();

  private api = inject(Api);
  private auth = inject(AuthService);
  private realtime = inject(Realtime);
  private router = inject(Router);
  private toast = inject(ToastService);

  readonly group = signal<GroupOrder | null>(null);
  readonly menu = signal<Dish[]>([]);
  readonly error = signal('');
  readonly address = signal(this.auth.currentUser()?.address ?? '');
  readonly busy = signal(false);

  readonly isHost = computed(() => this.group()?.host._id === this.auth.currentUser()?._id);
  readonly grand = computed(() => this.group()?.members.reduce((n, m) => n + sum(m.items), 0) ?? 0);
  readonly total = sum;

  constructor() {
    effect((onCleanup) => {
      const id = this.code().toUpperCase();
      untracked(() => {
        this.load(true);
        const live = this.realtime
          .watch('group_updated', { join: 'join_group', leave: 'leave_group', id })
          .subscribe(() => this.load());
        onCleanup(() => live.unsubscribe());
      });
    });
  }

  private load(withMenu = false) {
    this.api.get<GroupOrder>(`/group-orders/${encodeURIComponent(this.code())}`).subscribe({
      next: (g) => {
        this.group.set(g);
        if (withMenu) {
          this.api.get<{ menu: Dish[] }>(`/restaurants/${g.restaurant._id}`).subscribe({
            next: (data) => this.menu.set(data.menu),
            error: (err) => this.toast.error(err)
          });
        }
      },
      error: (err) => { if (!this.group()) this.error.set(errorText(err)); }
    });
  }

  myQuantity(dishId: string) {
    const me = this.auth.currentUser()?._id;
    return this.group()?.members.find((m) => m.user._id === me)?.items.find((i) => i.menuItem === dishId)?.quantity ?? 0;
  }

  setQuantity(menuItem: string, quantity: number) {
    this.api.put<GroupOrder>(`/group-orders/${this.group()!.code}/items`, { menuItem, quantity }).subscribe({
      next: (g) => this.group.set(g),
      error: (err) => this.toast.error(err)
    });
  }

  share() {
    const link = `${location.origin}/group/${this.group()!.code}`;
    const copied = navigator.clipboard?.writeText(link);
    if (!copied) this.toast.show(link);
    else copied.then(() => this.toast.show('Invite link copied'), () => this.toast.show(link));
  }

  checkout() {
    this.busy.set(true);
    this.api.post<Order>(`/group-orders/${this.group()!.code}/checkout`, { deliveryAddress: this.address().trim() }).subscribe({
      next: (order) => this.router.navigate(['/track', order._id]),
      error: (err) => { this.busy.set(false); this.toast.error(err); }
    });
  }
}
