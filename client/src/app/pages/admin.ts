import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Api } from '../core/api.service';
import { ConfirmService } from '../core/confirm.service';
import { Kitchen, User } from '../core/models';
import { ToastService, errorText } from '../core/toast.service';

interface Overview {
  stats: { orders: number; users: number; kitchens: number; revenue: number };
  monthly: { month: string; sales: number }[];
  pending: Kitchen[];
  users: (User & { createdAt: string })[];
  planRequests: { _id: string; planName: string; price: number; createdAt: string; user?: { name: string; email: string; phone?: string } }[];
}

@Component({
  selector: 'app-admin',
  imports: [DatePipe],
  template: `
    <div class="wrap page">
      <div class="page-head"><h1>Admin</h1></div>
      @if (error()) {
        <div class="empty"><p>{{ error() }}</p><button class="btn" (click)="load()">Try again</button></div>
      } @else if (!data()) {
        <div class="skeleton"></div>
      } @else {
        @let d = data()!;
        <div class="stats">
          <div class="card stat"><b>₹{{ d.stats.revenue }}</b><span>Delivered sales</span></div>
          <div class="card stat"><b>{{ d.stats.orders }}</b><span>Orders</span></div>
          <div class="card stat"><b>{{ d.stats.kitchens }}</b><span>Live kitchens</span></div>
          <div class="card stat"><b>{{ d.stats.users }}</b><span>Accounts</span></div>
        </div>

        <section class="section stack">
          <h2>Kitchens waiting for approval</h2>
          @for (k of d.pending; track k._id) {
            <article class="card row between">
              <div>
                <h3>{{ k.name }}</h3>
                <p class="muted small">{{ k.providerType === 'home_chef' ? 'Home kitchen' : 'Restaurant' }} · {{ k.location }} · {{ k.owner?.name }} ({{ k.owner?.email }})</p>
              </div>
              <div class="row">
                <button class="btn btn-small btn-primary" (click)="approve(k)">Approve</button>
                <button class="btn btn-small" (click)="reject(k)">Reject</button>
              </div>
            </article>
          } @empty {
            <p class="muted">No applications waiting.</p>
          }
        </section>

        <section class="section stack">
          <h2>Plan requests</h2>
          @for (r of d.planRequests; track r._id) {
            <article class="card row between">
              <div>
                <h3>{{ r.planName }} · ₹{{ r.price }}</h3>
                <p class="muted small">{{ r.user?.name }} · {{ r.user?.email }} @if (r.user?.phone) { · {{ r.user?.phone }} } · {{ r.createdAt | date: 'd MMM' }}</p>
              </div>
              <button class="btn btn-small btn-primary" (click)="activate(r)">Payment received</button>
            </article>
          } @empty {
            <p class="muted">No requests waiting.</p>
          }
        </section>

        <section class="card section">
          <h2>Delivered sales by month</h2>
          @if (d.monthly.length) {
            <ul class="chart">
              @for (m of d.monthly; track m.month) {
                <li><span class="strong small">₹{{ m.sales }}</span><i [style.height.%]="(m.sales / peak()) * 100"></i><span class="muted small">{{ m.month + '-01' | date: 'MMM y' }}</span></li>
              }
            </ul>
          } @else {
            <p class="muted">Nothing delivered yet.</p>
          }
        </section>

        <section class="card section scroll">
          <h2>Newest accounts</h2>
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th></tr></thead>
            <tbody>
              @for (u of d.users; track u._id) {
                <tr><td>{{ u.name }}</td><td>{{ u.email }}</td><td>{{ u.role.replace('_', ' ') }}</td><td>{{ u.createdAt | date: 'd MMM y' }}</td></tr>
              }
            </tbody>
          </table>
        </section>
      }
    </div>
  `,
  styles: `
    .chart { list-style: none; display: flex; gap: 1rem; align-items: flex-end; height: 220px; margin-top: 1rem; }
    .chart li { flex: 1; max-width: 90px; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 0.3rem; }
    .chart i { width: 100%; min-height: 4px; max-height: calc(100% - 52px); background: var(--chilli); border-radius: 8px 8px 0 0; }
    .scroll { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; margin-top: 0.75rem; font-size: 0.9rem; }
    th, td { text-align: left; padding: 0.55rem 0.75rem 0.55rem 0; border-bottom: 1px solid var(--line); white-space: nowrap; }
  `
})
export class AdminPage {
  private api = inject(Api);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);

  readonly data = signal<Overview | null>(null);
  readonly error = signal('');
  readonly peak = computed(() => Math.max(1, ...(this.data()?.monthly.map((m) => m.sales) ?? [])));

  constructor() {
    this.load();
  }

  load() {
    this.error.set('');
    this.api.get<Overview>('/admin/overview').subscribe({ next: (d) => this.data.set(d), error: (e) => this.error.set(errorText(e)) });
  }

  approve(k: Kitchen) {
    this.api.put(`/admin/restaurants/${k._id}/approve`).subscribe({
      next: () => { this.toast.show(`${k.name} is live`); this.load(); },
      error: (e) => this.toast.error(e)
    });
  }

  async reject(k: Kitchen) {
    if (!(await this.confirm.ask({ title: `Reject ${k.name}?`, text: 'The application is deleted.', yes: 'Reject' }))) return;
    this.api.delete(`/admin/restaurants/${k._id}`).subscribe({ next: () => this.load(), error: (e) => this.toast.error(e) });
  }

  async activate(r: Overview['planRequests'][number]) {
    const ok = await this.confirm.ask({ title: 'Payment received?', text: `This starts ${r.planName} for ${r.user?.name}. Only confirm once you have the ₹${r.price}.`, yes: 'Activate plan' });
    if (!ok) return;
    this.api.put(`/admin/subscriptions/${r._id}/activate`).subscribe({ next: () => this.load(), error: (e) => this.toast.error(e) });
  }
}
