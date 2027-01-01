import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { Nutrition } from '../core/models';
import { ToastService } from '../core/toast.service';

interface Summary { orders: number; totals: Nutrition; unknownItems: number }

@Component({
  selector: 'app-account',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="wrap page narrow">
      <div class="page-head row between">
        <div><h1>{{ user()?.name }}</h1><p>{{ user()?.email }}</p></div>
        <button class="btn" (click)="auth.logout()">Sign out</button>
      </div>

      @if (isCustomer()) {
        <div class="stats">
          <div class="card stat"><b>{{ user()?.rewardPoints ?? 0 }}</b><span>Reward points (1 point = ₹1)</span></div>
          <div class="card stat"><b>{{ summary()?.orders ?? '–' }}</b><span>Orders in 30 days</span></div>
        </div>

        <section class="section">
          <h2>What you ate, last 30 days</h2>
          @if (summary()?.orders) {
            <div class="stats section-body">
              <div class="card stat"><b>{{ summary()!.totals.calories }}</b><span>kcal</span></div>
              <div class="card stat"><b>{{ summary()!.totals.protein }}g</b><span>Protein</span></div>
              <div class="card stat"><b>{{ summary()!.totals.carbs }}g</b><span>Carbs</span></div>
              <div class="card stat"><b>{{ summary()!.totals.fats }}g</b><span>Fat</span></div>
            </div>
            @if (summary()!.unknownItems) { <p class="muted small">Dishes without nutrition data, not counted: {{ summary()!.unknownItems }}.</p> }
          } @else {
            <p class="muted">Totals appear after your first delivered order. <a routerLink="/home">Find something to eat</a></p>
          }
        </section>

        <section class="section">
          <h2>Food goals</h2>
          <p class="muted">We suggest dishes that meet all the goals you pick.</p>
          <div class="chips section-body" role="group" aria-label="Food goals">
            @for (g of goals; track g.value) {
              <button type="button" class="chip" [class.on]="picked().includes(g.value)" [attr.aria-pressed]="picked().includes(g.value)" (click)="toggle(g.value)">{{ g.label }}</button>
            }
          </div>
        </section>
      }

      <section class="section">
        <h2>Your details</h2>
        <form class="card stack section-body" (ngSubmit)="save()">
          <div class="form-grid">
            <label class="field">Name<input class="input" name="name" required maxlength="60" [(ngModel)]="form.name" /></label>
            <label class="field">Phone<input class="input" name="phone" type="tel" maxlength="20" [(ngModel)]="form.phone" /></label>
          </div>
          <label class="field">Delivery address<textarea class="input" name="address" maxlength="300" [(ngModel)]="form.address"></textarea></label>
          <div><button class="btn btn-primary" [disabled]="!form.name.trim()">Save details</button></div>
        </form>
      </section>

      <section class="section">
        <h2>Change password</h2>
        <form class="card stack section-body" (ngSubmit)="changePassword()">
          <div class="form-grid">
            <label class="field">Current password<input class="input" name="current" type="password" autocomplete="current-password" [(ngModel)]="passwords.current" /></label>
            <label class="field">New password<input class="input" name="next" type="password" autocomplete="new-password" [(ngModel)]="passwords.next" /><small>At least 8 characters.</small></label>
          </div>
          <div><button class="btn" [disabled]="!passwords.current || passwords.next.length < 8">Change password</button></div>
        </form>
      </section>
    </div>
  `,
  styles: `.section-body { margin-top: 1rem; }`
})
export class AccountPage {
  auth = inject(AuthService);
  private api = inject(Api);
  private toast = inject(ToastService);

  readonly goals = [
    { value: 'high_protein', label: 'High protein' },
    { value: 'low_carb', label: 'Low carb' },
    { value: 'keto', label: 'Keto' },
    { value: 'low_fat', label: 'Low fat' },
    { value: 'weight_loss', label: 'Under 400 kcal' },
    { value: 'vegan', label: 'Vegan' }
  ];
  readonly user = this.auth.currentUser;
  readonly isCustomer = computed(() => this.user()?.role === 'customer');
  readonly picked = computed(() => this.user()?.healthGoals ?? []);
  readonly summary = signal<Summary | null>(null);
  form = { name: this.user()?.name ?? '', phone: this.user()?.phone ?? '', address: this.user()?.address ?? '' };

  passwords = { current: '', next: '' };

  changePassword() {
    this.api.put('/auth/password', this.passwords).subscribe({
      next: () => { this.passwords = { current: '', next: '' }; this.toast.show('Password changed'); },
      error: (e) => this.toast.error(e)
    });
  }

  constructor() {
    this.api.get<Summary>('/recommendations/summary').subscribe({ next: (s) => this.summary.set(s), error: () => {} });
  }

  toggle(goal: string) {
    const goals = this.picked().includes(goal) ? this.picked().filter((g) => g !== goal) : [...this.picked(), goal];
    this.auth.updateProfile({ healthGoals: goals }).subscribe({ error: (e) => this.toast.error(e) });
  }

  save() {
    this.auth.updateProfile(this.form).subscribe({
      next: () => this.toast.show('Saved'),
      error: (e) => this.toast.error(e)
    });
  }
}
