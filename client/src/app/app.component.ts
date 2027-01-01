import { Component, ElementRef, computed, effect, inject, untracked, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth.service';
import { BRAND } from './core/brand';
import { CartService } from './core/cart.service';
import { ConfirmService } from './core/confirm.service';
import { ToastService } from './core/toast.service';
import { Icon, IconName } from './shared/icon';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `
    <a class="skip" href="#main" (click)="skip($event)">Skip to content</a>
    <header>
      <div class="wrap bar-row">
        <a class="logo" routerLink="/home" [attr.aria-label]="brand.name + ' home'">{{ brand.wordmark[0] }}<b>{{ brand.wordmark[1] }}</b></a>
        <nav class="top-nav" aria-label="Main">
          @for (link of links(); track link.path) {
            <a [routerLink]="link.path" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: false }">{{ link.label }}</a>
          }
        </nav>
        <div class="actions">
          @if (shops()) {
            <a class="btn btn-small" routerLink="/cart"><app-icon name="cart" /> Cart @if (cart.count()) { <span class="count">{{ cart.count() }}</span> }</a>
          }
          @if (auth.currentUser(); as user) {
            <a class="who" routerLink="/account" [title]="'Account of ' + user.name">
              <span class="avatar">{{ user.name.charAt(0) }}</span>
              @if (shops()) { <span class="points">{{ user.rewardPoints }} pts</span> }
            </a>
          } @else {
            <a class="btn btn-small btn-primary" routerLink="/login">Sign in</a>
          }
        </div>
      </div>
    </header>

    <main id="main" tabindex="-1"><router-outlet /></main>

    <footer>
      <div class="wrap row between">
        <p><span class="logo">{{ brand.wordmark[0] }}<b>{{ brand.wordmark[1] }}</b></span> © {{ year }} {{ brand.name }}. Pay on delivery.</p>
        <p class="row">
          <a routerLink="/plans">Meal plans</a>
          <a routerLink="/register">Cook or deliver with us</a>
          @if (brand.supportEmail) { <a [href]="'mailto:' + brand.supportEmail">Help</a> }
        </p>
      </div>
    </footer>

    <nav class="tabbar" aria-label="Sections">
      @for (link of tabs(); track link.path) {
        <a [routerLink]="link.path" routerLinkActive="on">
          <span class="tab-icon"><app-icon [name]="link.icon" />@if (link.path === '/cart' && cart.count()) { <span class="count">{{ cart.count() }}</span> }</span>
          {{ link.label }}
        </a>
      }
    </nav>

    <dialog #dialog class="card dialog" aria-labelledby="confirm-title" (cancel)="$event.preventDefault(); confirm.answer(false)">
      @if (confirm.request(); as r) {
        <h2 id="confirm-title">{{ r.title }}</h2>
        <p>{{ r.text }}</p>
        <div class="row">
          <button class="btn btn-primary" (click)="confirm.answer(true)">{{ r.yes }}</button>
          <button class="btn" (click)="confirm.answer(false)" autofocus>{{ r.no || 'Go back' }}</button>
        </div>
      }
    </dialog>

    <div class="toasts" aria-live="polite">
      @for (t of toast.items(); track t.id) { <div class="toast rise" [class.bad]="t.bad">{{ t.text }}</div> }
    </div>
  `,
  styles: `
    header { position: sticky; top: 0; z-index: 20; background: var(--paper); border-bottom: 1.5px solid var(--line); }
    .bar-row { display: flex; align-items: center; gap: 1.5rem; min-height: 68px; }
    .logo { font: 800 1.75rem/1 var(--display); letter-spacing: -0.05em; text-decoration: none; }
    .logo b { color: var(--chilli); }
    nav { display: flex; gap: 0.25rem; flex: 1; overflow-x: auto; }
    nav a { padding: 0.5rem 0.8rem; border-radius: 9px; text-decoration: none; font-weight: 700; color: var(--ink-soft); white-space: nowrap; }
    nav a:hover { color: var(--ink); }
    nav a.on { color: var(--ink); background: var(--turmeric-soft); }
    .actions { display: flex; align-items: center; gap: 0.75rem; }
    .count { background: var(--chilli); color: #fff; border-radius: 99px; min-width: 20px; padding-inline: 5px; font-size: 0.75rem; line-height: 20px; }
    .who { display: flex; align-items: center; gap: 0.4rem; text-decoration: none; min-height: 44px; }
    .avatar { width: 38px; height: 38px; border-radius: 50%; background: var(--ink); color: var(--paper); display: grid; place-items: center; font: 800 1.05rem var(--display); text-transform: uppercase; }
    .points { font-size: 0.8rem; font-weight: 800; }
    main { display: block; min-height: 72vh; outline: none; }
    footer { border-top: 1.5px solid var(--line); padding-block: 1.75rem 2rem; font-size: 0.875rem; color: var(--ink-soft); }
    footer .logo { font-size: 1.15rem; margin-right: 0.75rem; color: var(--ink); }
    footer .row { gap: 1.25rem; }
    .dialog { margin: auto; width: min(420px, 100% - 2rem); color: var(--ink); }
    .dialog[open] { display: flex; flex-direction: column; gap: 1rem; }
    .dialog::backdrop { background: rgb(24 41 31 / 0.55); }
    .tabbar { display: none; }
    .toasts { position: fixed; z-index: 60; left: 50%; bottom: 1.25rem; transform: translateX(-50%); display: flex; flex-direction: column; gap: 0.5rem; width: min(420px, 100% - 2rem); }
    .toast { background: var(--ink); color: var(--paper); border-radius: 12px; padding: 0.8rem 1rem; font-weight: 600; box-shadow: var(--shadow); }
    .toast.bad { background: var(--chilli-deep); color: #fff; }
    @media (max-width: 760px) {
      .actions { margin-left: auto; }
      .top-nav, .points { display: none; }
      footer { padding-bottom: calc(6rem + env(safe-area-inset-bottom)); }
      .tabbar { display: flex; position: fixed; z-index: 25; inset: auto 0 0 0; background: var(--card); border-top: 1.5px solid var(--line); padding: 0.25rem 0.25rem calc(0.25rem + env(safe-area-inset-bottom)); }
      .tabbar a { flex: 1; min-height: 52px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; border-radius: 10px; text-decoration: none; font-size: 0.72rem; font-weight: 700; color: var(--ink-soft); }
      .tabbar a.on { color: var(--ink); background: var(--turmeric-soft); }
      .tab-icon { position: relative; display: inline-flex; }
      .tab-icon .count { position: absolute; top: -6px; left: 14px; }
      .toasts { bottom: calc(5rem + env(safe-area-inset-bottom)); }
    }
  `
})
export class AppComponent {
  auth = inject(AuthService);
  cart = inject(CartService);
  toast = inject(ToastService);
  confirm = inject(ConfirmService);
  readonly brand = BRAND;
  readonly year = new Date().getFullYear();
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Bottom bar on phones: at most five places, each with an icon and a label. */
  tabs = computed<{ path: string; label: string; icon: IconName }[]>(() => {
    const account = this.auth.isLoggedIn()
      ? { path: '/account', label: 'Account', icon: 'user' as const }
      : { path: '/login', label: 'Sign in', icon: 'user' as const };
    const browse = { path: '/home', label: 'Browse', icon: 'home' as const };
    switch (this.role()) {
      case 'home_chef':
      case 'restaurant_owner':
        return [{ path: '/kitchen', label: 'Kitchen', icon: 'kitchen' }, browse, account];
      case 'delivery_partner':
        return [{ path: '/delivery', label: 'Deliveries', icon: 'bike' }, browse, account];
      case 'admin':
        return [{ path: '/admin', label: 'Admin', icon: 'shield' }, browse, account];
      default:
        return [
          { path: '/home', label: 'Discover', icon: 'home' },
          ...(this.role() ? [{ path: '/orders', label: 'Orders', icon: 'orders' as const }] : []),
          { path: '/plans', label: 'Plans', icon: 'plans' },
          { path: '/cart', label: 'Cart', icon: 'cart' },
          account
        ];
    }
  });

  private role = computed(() => this.auth.currentUser()?.role);
  /** Customers and visitors get the shopping navigation. */
  shops = computed(() => !this.role() || this.role() === 'customer');

  links = computed(() => {
    switch (this.role()) {
      case 'home_chef':
      case 'restaurant_owner':
        return [{ path: '/kitchen', label: 'My kitchen' }, { path: '/home', label: 'Browse' }];
      case 'delivery_partner':
        return [{ path: '/delivery', label: 'Deliveries' }, { path: '/home', label: 'Browse' }];
      case 'admin':
        return [{ path: '/admin', label: 'Admin' }, { path: '/home', label: 'Browse' }];
      default:
        return [
          { path: '/home', label: 'Discover' },
          ...(this.role() ? [{ path: '/orders', label: 'Orders' }] : []),
          { path: '/plans', label: 'Meal plans' }
        ];
    }
  });

  constructor() {
    effect(() => {
      const open = !!this.confirm.request();
      const el = this.dialog().nativeElement;
      if (open && !el.open) el.showModal();
      if (!open && el.open) el.close();
    });
    // Adding from a second kitchen: ask before emptying the cart.
    effect(() => {
      const next = this.cart.conflict();
      if (!next) return;
      untracked(() => this.confirm
        .ask({
          title: 'Start a new cart?',
          text: `Your cart has dishes from ${this.cart.cart().restaurant?.name}. One order comes from one kitchen, so adding from ${next.restaurant.name} will empty it.`,
          yes: 'Start new cart',
          no: 'Keep current cart'
        })
        .then((ok) => this.cart.resolveConflict(ok)));
    });
    if (this.auth.isLoggedIn()) this.auth.refresh().subscribe({ error: () => {} });
  }

  skip(event: Event) {
    event.preventDefault();
    document.getElementById('main')?.focus();
  }
}
