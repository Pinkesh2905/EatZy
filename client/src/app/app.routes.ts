import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { guestOnly, role, signedIn } from './core/guards';

const auth = () => import('./pages/auth').then((m) => m.AuthPage);

export const routes: Routes = [
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  { path: 'home', title: 'EatZy', loadComponent: () => import('./pages/home').then((m) => m.HomePage) },
  { path: 'chefs', redirectTo: () => inject(Router).createUrlTree(['/home'], { queryParams: { type: 'home_chef' } }) },
  { path: 'restaurant/:id', title: 'Menu · EatZy', loadComponent: () => import('./pages/restaurant').then((m) => m.RestaurantPage) },
  { path: 'cart', title: 'Your cart · EatZy', loadComponent: () => import('./pages/cart').then((m) => m.CartPage) },
  { path: 'login', title: 'Sign in · EatZy', data: { mode: 'login' }, canActivate: [guestOnly], loadComponent: auth },
  { path: 'register', title: 'Create account · EatZy', data: { mode: 'register' }, canActivate: [guestOnly], loadComponent: auth },
  { path: 'auth/login', redirectTo: 'login' },
  { path: 'auth/register', redirectTo: 'register' },
  { path: 'orders', title: 'Your orders · EatZy', canActivate: [signedIn], loadComponent: () => import('./pages/orders').then((m) => m.OrdersPage) },
  { path: 'track/:id', title: 'Track order · EatZy', canActivate: [signedIn], loadComponent: () => import('./pages/track').then((m) => m.TrackPage) },
  { path: 'group/:code', title: 'Group order · EatZy', canActivate: [signedIn], loadComponent: () => import('./pages/group').then((m) => m.GroupPage) },
  { path: 'plans', title: 'Meal plans · EatZy', loadComponent: () => import('./pages/plans').then((m) => m.PlansPage) },
  { path: 'subscriptions', redirectTo: 'plans' },
  { path: 'account', title: 'Your account · EatZy', canActivate: [signedIn], loadComponent: () => import('./pages/account').then((m) => m.AccountPage) },
  { path: 'health-stats', redirectTo: 'account' },
  { path: 'kitchen', title: 'My kitchen · EatZy', canActivate: [role('home_chef', 'restaurant_owner')], loadComponent: () => import('./pages/kitchen').then((m) => m.KitchenPage) },
  { path: 'chef/dashboard', redirectTo: 'kitchen' },
  { path: 'delivery', title: 'Deliveries · EatZy', canActivate: [role('delivery_partner')], loadComponent: () => import('./pages/delivery').then((m) => m.DeliveryPage) },
  { path: 'delivery/dashboard', redirectTo: 'delivery' },
  { path: 'admin', title: 'Admin · EatZy', canActivate: [role('admin')], loadComponent: () => import('./pages/admin').then((m) => m.AdminPage) },
  { path: 'admin/overview', redirectTo: 'admin' },
  { path: '**', title: 'Not found · EatZy', loadComponent: () => import('./pages/not-found').then((m) => m.NotFoundPage) }
];
