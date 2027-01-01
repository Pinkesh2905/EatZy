import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_BASE_URL } from './api.config';

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);

  get<T>(path: string) { return this.http.get<T>(API_BASE_URL + path); }
  post<T>(path: string, body: object = {}) { return this.http.post<T>(API_BASE_URL + path, body); }
  put<T>(path: string, body: object = {}) { return this.http.put<T>(API_BASE_URL + path, body); }
  delete<T = void>(path: string) { return this.http.delete<T>(API_BASE_URL + path); }
}
