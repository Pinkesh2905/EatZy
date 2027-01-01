import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { API_BASE_URL } from './api.config';
import { Session, User, UserRole } from './models';

const KEY = 'eatzy_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);

  readonly currentUser = signal<Session | null>(this.restore());
  readonly isLoggedIn = computed(() => !!this.currentUser()?.token);

  token() {
    return this.currentUser()?.token ?? null;
  }

  login(email: string, password: string) {
    return this.http.post<Session>(`${API_BASE_URL}/auth/login`, { email, password }).pipe(tap((s) => this.save(s)));
  }

  register(data: object) {
    return this.http.post<Session>(`${API_BASE_URL}/auth/register`, data).pipe(tap((s) => this.save(s)));
  }

  refresh() {
    return this.http.get<User>(`${API_BASE_URL}/auth/profile`).pipe(tap((u) => this.merge(u)));
  }

  updateProfile(data: object) {
    return this.http.put<User>(`${API_BASE_URL}/auth/profile`, data).pipe(tap((u) => this.merge(u)));
  }

  homeFor(role: UserRole | undefined = this.currentUser()?.role): string {
    switch (role) {
      case 'restaurant_owner':
      case 'home_chef':
        return '/kitchen';
      case 'delivery_partner':
        return '/delivery';
      case 'admin':
        return '/admin';
      default:
        return '/home';
    }
  }

  logout(returnUrl?: string) {
    localStorage.removeItem(KEY);
    this.currentUser.set(null);
    this.router.navigate(['/login'], { queryParams: returnUrl ? { returnUrl } : {} });
  }

  private merge(user: User) {
    const current = this.currentUser();
    if (current) this.save({ ...current, ...user });
  }

  private save(session: Session) {
    localStorage.setItem(KEY, JSON.stringify(session));
    this.currentUser.set(session);
  }

  private restore(): Session | null {
    try {
      return JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch {
      return null;
    }
  }
}
