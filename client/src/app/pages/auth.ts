import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { errorText } from '../core/toast.service';

@Component({
  selector: 'app-auth',
  imports: [FormsModule, RouterLink],
  template: `
    @let signup = mode() === 'register';
    <div class="wrap page box">
      <div class="page-head">
        <h1>{{ signup ? 'Pull up a chair' : 'Welcome back' }}</h1>
        <p>{{ signup ? 'Order food, cook it, or deliver it.' : 'Sign in to order and track your food.' }}</p>
      </div>

      <form class="card stack" #f="ngForm" (ngSubmit)="submit(f.valid)" novalidate>
        @if (signup) {
          <fieldset>
            <legend class="strong">I want to</legend>
            <div class="roles">
              @for (r of roles; track r.value) {
                <label class="role" [class.on]="form.role === r.value">
                  <input class="sr-only" type="radio" name="role" [value]="r.value" [(ngModel)]="form.role" />
                  <b>{{ r.label }}</b><span class="muted small">{{ r.hint }}</span>
                </label>
              }
            </div>
          </fieldset>
          <label class="field">Your name<input class="input" name="name" autocomplete="name" required maxlength="60" #name="ngModel" [attr.aria-invalid]="name.invalid && name.touched" [(ngModel)]="form.name" />
            @if (name.invalid && name.touched) { <span class="field-error">Tell us what to call you.</span> }
          </label>
        }
        <label class="field">Email<input class="input" type="email" name="email" inputmode="email" autocomplete="email" required email #email="ngModel" [attr.aria-invalid]="email.invalid && email.touched" [(ngModel)]="form.email" />
          @if (email.invalid && email.touched) { <span class="field-error">Enter an email like name@example.com.</span> }
        </label>
        <label class="field">Password
          <input class="input" [type]="show() ? 'text' : 'password'" name="password" required [minlength]="signup ? 8 : 1"
                 [autocomplete]="signup ? 'new-password' : 'current-password'" #password="ngModel" [attr.aria-invalid]="password.invalid && password.touched" [(ngModel)]="form.password" />
          @if (password.invalid && password.touched) { <span class="field-error">{{ signup ? 'Use at least 8 characters.' : 'Enter your password.' }}</span> }
          @else if (signup) { <small>At least 8 characters.</small> }
        </label>
        <label class="check small"><input type="checkbox" (change)="show.set(!show())" /> Show password</label>

        @if (signup) {
          <div class="form-grid">
            <label class="field">Phone<input class="input" type="tel" name="phone" autocomplete="tel" maxlength="20" [(ngModel)]="form.phone" /></label>
            <label class="field">Address<input class="input" name="address" autocomplete="street-address" maxlength="300" [(ngModel)]="form.address" /></label>
          </div>
        }

        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <button class="btn btn-primary btn-block" [disabled]="busy()">{{ busy() ? 'One moment…' : signup ? 'Create account' : 'Sign in' }}</button>
      </form>

      <p class="text">
        @if (signup) { Already have an account? <a class="link" routerLink="/login" queryParamsHandling="preserve">Sign in</a> }
        @else { New here? <a class="link" routerLink="/register" queryParamsHandling="preserve">Create an account</a> }
      </p>
    </div>
  `,
  styles: `
    .box { max-width: 520px; }
    fieldset { border: 0; }
    .roles { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; margin-top: 0.5rem; }
    .role { border: 1.5px solid var(--line); border-radius: 11px; padding: 0.65rem 0.75rem; display: flex; flex-direction: column; cursor: pointer; }
    .role.on { border-color: var(--ink); background: var(--turmeric-soft); box-shadow: 0 3px 0 var(--ink); }
    .role:focus-within { outline: 3px solid var(--turmeric); }
    .text { text-align: center; margin-top: 1.25rem; }
  `
})
export class AuthPage {
  readonly mode = input<'login' | 'register'>('login');

  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  readonly roles = [
    { value: 'customer', label: 'Order food', hint: 'Eat well' },
    { value: 'home_chef', label: 'Cook at home', hint: 'Sell your food' },
    { value: 'restaurant_owner', label: 'List a restaurant', hint: 'Take orders' },
    { value: 'delivery_partner', label: 'Deliver', hint: 'Earn per trip' }
  ];
  form = { role: 'customer', name: '', email: '', password: '', phone: '', address: '' };
  readonly busy = signal(false);
  readonly show = signal(false);
  readonly error = signal('');

  submit(valid: boolean | null) {
    if (!valid) {
      this.error.set(this.mode() === 'register' ? 'Fill in your name, a valid email and a password of 8 or more characters.' : 'Enter your email and password.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    const request = this.mode() === 'register' ? this.auth.register(this.form) : this.auth.login(this.form.email, this.form.password);
    request.subscribe({
      next: () => {
        // Only follow in-app paths, never a full URL handed to us in the query string.
        const back = this.route.snapshot.queryParamMap.get('returnUrl');
        this.router.navigateByUrl(back?.startsWith('/') && !back.startsWith('//') ? back : this.auth.homeFor());
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(errorText(err));
      }
    });
  }
}
