import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { API_BASE_URL } from './api.config';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const token = req.url.startsWith(API_BASE_URL) ? auth.token() : null;

  return next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req).pipe(
    catchError((error: HttpErrorResponse) => {
      // An expired session: sign out once and come back here after signing in.
      if (error.status === 401 && token && auth.isLoggedIn()) {
        toast.show('Your session ended. Please sign in again.', true);
        auth.logout(router.url);
      }
      return throwError(() => error);
    })
  );
};
