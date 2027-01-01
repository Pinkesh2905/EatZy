import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, map } from 'rxjs';
import { Api } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { BRAND } from '../core/brand';
import { Dish, Kitchen } from '../core/models';
import { errorText } from '../core/toast.service';
import { KitchenCard } from '../shared/kitchen-card';

@Component({
  selector: 'app-home',
  imports: [KitchenCard, RouterLink],
  template: `
    <section class="wrap hero">
      <div class="rise">
        <h1>{{ brand.headline }} <em>{{ brand.headlineAccent }}</em></h1>
        <p class="muted">{{ brand.pitch }}</p>
        <form class="search" role="search" (submit)="$event.preventDefault()">
          <label class="sr-only" for="q">Search dishes, cuisines or kitchens</label>
          <input id="q" class="input" type="search" autocomplete="off" placeholder="Try paneer, sushi or lasagna"
                 [value]="query()" (input)="type($any($event.target).value)" />
        </form>
      </div>
      <!-- A tiffin carrier drawn in CSS: three tiers, one handle. -->
      <div class="tiffin" aria-hidden="true">
        <i class="handle"></i>
        <i class="tier"><b>dal · 18g protein</b></i>
        <i class="tier"><b>roti · still warm</b></i>
        <i class="tier"><b>gajar halwa</b></i>
      </div>
    </section>

    <div class="wrap page">
      @if (forYou().length && !query()) {
        <section class="for-you">
          <div class="row between"><h2>Fits your goals</h2><a class="link" routerLink="/account">Change goals</a></div>
          <div class="rail">
            @for (d of forYou(); track d._id) {
              <a class="card pick" [routerLink]="['/restaurant', d.restaurant._id]">
                <b>{{ d.dishName }}</b>
                <span class="muted small">{{ d.restaurant.name }}</span>
                <span class="small strong">{{ d.nutritionInfo?.protein }}g protein · {{ d.nutritionInfo?.calories }} kcal · ₹{{ d.price }}</span>
              </a>
            }
          </div>
        </section>
      }

      <div class="row between filters">
        <div class="chips" role="group" aria-label="Kind of kitchen">
          @for (t of tabs; track t.value) {
            <button type="button" class="chip" [class.on]="kind() === t.value" [attr.aria-pressed]="kind() === t.value" (click)="setKind(t.value)">{{ t.label }}</button>
          }
        </div>
        <label class="row small strong">Sort
          <select class="input sort" (change)="sort.set($any($event.target).value)">
            <option value="rating">Top rated</option>
            <option value="fast">Fastest</option>
          </select>
        </label>
      </div>

      @if (cuisines().length > 1) {
        <div class="chips cuisines" role="group" aria-label="Cuisine">
          @for (c of cuisines(); track c) {
            <button type="button" class="chip" [class.on]="cuisine() === c" [attr.aria-pressed]="cuisine() === c" (click)="cuisine.set(cuisine() === c ? '' : c)">{{ c }}</button>
          }
        </div>
      }

      @if (error()) {
        <div class="empty">
          <h3>We couldn't load the kitchens</h3>
          <p>{{ error() }}</p>
          <button class="btn btn-primary" (click)="load()">Try again</button>
        </div>
      } @else if (loading()) {
        <div class="grid" aria-busy="true">@for (i of [1, 2, 3, 4, 5, 6]; track i) { <div class="skeleton"></div> }</div>
        @if (slow()) { <p class="muted" role="status">The server is waking up. This can take half a minute.</p> }
      } @else if (!shown().length) {
        <div class="empty">
          <h3>Nothing matches yet</h3>
          <p>Try another dish or cuisine, or clear your filters.</p>
          <button class="btn" (click)="clear()">Clear filters</button>
        </div>
      } @else {
        <div class="grid">
          @for (k of shown(); track k._id; let i = $index) {
            <app-kitchen-card class="rise" [style.animation-delay.ms]="i < 9 ? i * 60 : 0" [kitchen]="k" />
          }
        </div>
      }
    </div>

    @if (!signedIn()) {
      <section class="wrap how" aria-labelledby="how-title">
        <h2 id="how-title">How it works</h2>
        <ol class="grid">
          <li class="card"><b>1</b><h3>Pick a kitchen</h3><p class="muted">A restaurant, or a home cook nearby. Check protein and calories before you choose.</p></li>
          <li class="card"><b>2</b><h3>Order your way</h3><p class="muted">Order alone or share one code with friends so everyone picks their own plate.</p></li>
          <li class="card"><b>3</b><h3>Watch it arrive</h3><p class="muted">Follow it from the stove to your door, then pay the rider.</p></li>
        </ol>
        <div class="card partner row between">
          <div><h2>Cook well? Sell from your own kitchen.</h2><p>Put up your menu, take orders, see what sells.</p></div>
          <a class="btn btn-primary" routerLink="/register">Join as a cook or restaurant</a>
        </div>
      </section>
    }
  `,
  styles: `
    .hero { display: grid; grid-template-columns: 1.4fr 1fr; gap: 2rem; align-items: center; padding-block: 2.5rem 0.5rem; }
    h1 { font-size: clamp(2.4rem, 6.5vw, 4.4rem); }
    h1 em { font-style: normal; color: var(--chilli); }
    .hero p { margin-block: 1rem 1.5rem; max-width: 44ch; font-size: 1.1rem; }
    .search input { max-width: 460px; min-height: 56px; border: 2px solid var(--ink); border-radius: 14px; box-shadow: 0 4px 0 var(--ink); padding-inline: 1.1rem; }
    .tiffin { justify-self: center; width: min(270px, 100%); display: flex; flex-direction: column; align-items: center; gap: 6px; transform: rotate(4deg); }
    .handle { width: 130px; height: 56px; border: 7px solid var(--ink); border-bottom: 0; border-radius: 80px 80px 0 0; margin-bottom: -6px; }
    .tier { width: 100%; height: 70px; border: 2.5px solid var(--ink); border-radius: 12px 12px 22px 22px; background: var(--turmeric); display: grid; place-items: center; box-shadow: inset 0 -14px 0 rgb(24 41 31 / 0.1); animation: settle 0.6s cubic-bezier(0.3, 1.5, 0.5, 1) backwards; }
    .tier:nth-of-type(2) { background: var(--chilli); color: #fff; animation-delay: 0.1s; }
    .tier:nth-of-type(3) { background: var(--leaf); color: #fff; animation-delay: 0.2s; }
    .tier b { font: 700 1rem var(--display); }
    @keyframes settle { from { opacity: 0; transform: translateY(-30px); } }
    .how { padding-bottom: 3.5rem; }
    .how ol { list-style: none; margin-block: 1rem 1.25rem; }
    .how li b { display: inline-grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: var(--turmeric); border: 1.5px solid var(--ink); font-family: var(--display); margin-bottom: 0.75rem; }
    .partner { background: var(--ink); color: var(--paper); border-color: var(--ink); padding: 1.75rem; }
    .filters { margin-bottom: 1rem; }
    .sort { width: auto; min-height: 38px; padding-block: 0.25rem; }
    .cuisines { margin-bottom: 1.5rem; }
    .for-you { margin-bottom: 2.25rem; }
    .rail { display: flex; gap: 1rem; overflow-x: auto; padding-block: 0.75rem; }
    .pick { flex: 0 0 230px; display: flex; flex-direction: column; gap: 0.2rem; text-decoration: none; padding: 0.9rem; }
    @media (max-width: 760px) {
      .hero { grid-template-columns: 1fr; padding-top: 1.5rem; }
      .tiffin { display: none; }
      h1 { font-size: 2.1rem; }
      .hero p { margin-block: 0.6rem 1rem; font-size: 1rem; }
      /* One swipeable row, so kitchens stay near the top of a phone screen. */
      .cuisines { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; padding-block: 2px; }
      .cuisines .chip { flex: 0 0 auto; }
    }
  `
})
export class HomePage {
  private api = inject(Api);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private auth = inject(AuthService);

  readonly brand = BRAND;
  readonly signedIn = this.auth.isLoggedIn;
  readonly tabs = [
    { value: '', label: 'Everything' },
    { value: 'restaurant', label: 'Restaurants' },
    { value: 'home_chef', label: 'Home kitchens' }
  ];
  readonly kind = toSignal(this.route.queryParamMap.pipe(map((p) => p.get('type') ?? '')), { initialValue: '' });
  readonly query = signal('');
  readonly cuisine = signal('');
  readonly sort = signal('rating');
  readonly kitchens = signal<Kitchen[]>([]);
  readonly forYou = signal<Dish[]>([]);
  readonly loading = signal(true);
  readonly slow = signal(false);
  readonly error = signal('');

  readonly cuisines = computed(() => [...new Set(this.kitchens().flatMap((k) => k.cuisine))].sort());
  readonly shown = computed(() => {
    const list = this.kitchens().filter((k) => !this.cuisine() || k.cuisine.includes(this.cuisine()));
    return this.sort() === 'fast' ? [...list].sort((a, b) => (a.deliveryMinutes || 35) - (b.deliveryMinutes || 35)) : list;
  });

  private timer?: ReturnType<typeof setTimeout>;
  private request?: Subscription;

  constructor() {
    effect(() => {
      this.kind();
      untracked(() => this.load());
    });
    if (this.auth.isLoggedIn()) {
      this.api.get<Dish[]>('/recommendations').subscribe({ next: (d) => this.forYou.set(d), error: () => {} });
    }
  }

  type(value: string) {
    this.query.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.load(), 300);
  }

  setKind(type: string) {
    this.cuisine.set('');
    this.router.navigate([], { queryParams: { type: type || null }, replaceUrl: true });
  }

  clear() {
    this.query.set('');
    this.cuisine.set('');
    if (this.kind()) this.setKind('');
    else this.load();
  }

  load() {
    this.request?.unsubscribe();
    this.error.set('');
    const slow = setTimeout(() => this.slow.set(true), 4000);
    const params = new URLSearchParams();
    if (this.kind()) params.set('type', this.kind());
    if (this.query().trim()) params.set('q', this.query().trim());
    this.request = this.api.get<Kitchen[]>(`/restaurants?${params}`).subscribe({
      next: (list) => { this.kitchens.set(list); this.done(slow); },
      error: (err) => { this.error.set(errorText(err)); this.done(slow); }
    });
  }

  private done(slow: ReturnType<typeof setTimeout>) {
    clearTimeout(slow);
    this.slow.set(false);
    this.loading.set(false);
  }
}
