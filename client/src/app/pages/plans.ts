import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { ConfirmService } from '../core/confirm.service';
import { Plan, Subscription } from '../core/models';
import { ToastService, errorText } from '../core/toast.service';

@Component({
  selector: 'app-plans',
  imports: [DatePipe],
  template: `
    <div class="wrap page narrow">
      <div class="page-head">
        <h1>Meal plans</h1>
        <p>Prepaid meal credits and free delivery. Request a plan, pay our team by cash or UPI, and we switch it on.</p>
      </div>

      @if (current(); as sub) {
        <div class="card stack">
          @if (sub.status === 'pending') {
            <span class="tag">Waiting for payment</span>
            <h2>{{ sub.planName }} requested</h2>
            <p>Our team will contact you to collect payment. Your credits start once it is confirmed.</p>
          } @else {
            <span class="tag green">Your plan</span>
            <h2>{{ sub.planName }}</h2>
            <p>{{ sub.remainingMeals }} of {{ sub.mealsPerWeek }} meal credits left · ends {{ sub.endDate | date: 'd MMM y' }}</p>
            <div class="bar"><i [style.width.%]="(sub.remainingMeals / sub.mealsPerWeek) * 100"></i></div>
          }
          <div><button class="btn btn-small" (click)="cancel(sub)">{{ sub.status === 'pending' ? 'Withdraw request' : 'Cancel plan' }}</button></div>
        </div>
      }

      @if (error()) {
        <div class="empty"><p>{{ error() }}</p><button class="btn" (click)="load()">Try again</button></div>
      } @else {
        <div class="grid section">
          @for (p of plans(); track p.id) {
            <article class="card stack" [class.best]="p.id === 'monthly'">
              <h2>{{ p.planName }}</h2>
              <p class="price">₹{{ p.price }}<span class="muted small"> / {{ p.type === 'weekly' ? 'week' : 'month' }}</span></p>
              <p class="muted">About ₹{{ perMeal(p) }} a meal</p>
              <ul>@for (f of p.features; track f) { <li>{{ f }}</li> }</ul>
              <button class="btn btn-block" [class.btn-primary]="p.id === 'monthly'" (click)="join(p)" [disabled]="!!current() || busy()">
                {{ current() ? 'You have a plan' : 'Request ' + p.planName }}
              </button>
            </article>
          } @empty {
            <div class="skeleton"></div>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .best { border: 2px solid var(--ink); background: var(--turmeric-soft); }
    .price { font: 800 2.4rem var(--display); }
    ul { padding-left: 1.1rem; flex: 1; }
  `
})
export class PlansPage {
  private api = inject(Api);
  private auth = inject(AuthService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly plans = signal<Plan[]>([]);
  readonly current = signal<Subscription | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);

  constructor() {
    this.load();
  }

  load() {
    this.error.set('');
    this.api.get<Plan[]>('/subscriptions/plans').subscribe({ next: (p) => this.plans.set(p), error: (e) => this.error.set(errorText(e)) });
    if (this.auth.isLoggedIn()) {
      this.api.get<Subscription | null>('/subscriptions/my').subscribe({ next: (s) => this.current.set(s), error: () => {} });
    }
  }

  perMeal(p: Plan) {
    return Math.round(p.price / p.meals);
  }

  join(plan: Plan) {
    if (!this.auth.isLoggedIn()) {
      this.router.navigate(['/login'], { queryParams: { returnUrl: '/plans' } });
      return;
    }
    this.busy.set(true);
    this.api.post<Subscription>('/subscriptions', { planId: plan.id }).subscribe({
      next: (s) => { this.current.set(s); this.busy.set(false); this.toast.show(`${plan.planName} requested`); },
      error: (err) => { this.busy.set(false); this.toast.error(err); }
    });
  }

  async cancel(sub: Subscription) {
    const pending = sub.status === 'pending';
    const ok = await this.confirm.ask({
      title: pending ? 'Withdraw your request?' : 'Cancel your plan?',
      text: pending ? 'You can request a plan again any time.' : 'Unused meal credits will be lost.',
      yes: pending ? 'Withdraw' : 'Cancel plan',
      no: 'Keep it'
    });
    if (!ok) return;
    this.api.delete('/subscriptions/my').subscribe({
      next: () => { this.current.set(null); this.toast.show(pending ? 'Request withdrawn' : 'Plan cancelled'); },
      error: (err) => this.toast.error(err)
    });
  }
}
