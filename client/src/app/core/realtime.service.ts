import { Injectable, effect, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Socket, io } from 'socket.io-client';
import { API_ORIGIN } from './api.config';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class Realtime {
  private auth = inject(AuthService);
  private socket?: Socket;
  private token: string | null = null;

  constructor() {
    // Drop the connection when the signed-in person changes.
    effect(() => {
      if (this.auth.token() !== this.token) this.close();
    });
  }

  /**
   * Fires whenever `event` arrives, and again after a reconnect so nothing missed stays stale.
   * `room` is re-joined on every connect.
   */
  watch(event: string, room?: { join: string; leave: string; id: string }): Observable<void> {
    return new Observable<void>((subscriber) => {
      const socket = this.connect();
      if (!socket) return;
      let connectedBefore = socket.connected;
      const notify = (data?: { _id?: string; code?: string }) => {
        const id = data?._id ?? data?.code;
        if (!room || !id || id === room.id) subscriber.next();
      };
      const onConnect = () => {
        if (room) socket.emit(room.join, room.id);
        if (connectedBefore) subscriber.next();
        connectedBefore = true;
      };
      socket.on('connect', onConnect);
      socket.on(event, notify);
      if (socket.connected && room) socket.emit(room.join, room.id);
      return () => {
        socket.off('connect', onConnect);
        socket.off(event, notify);
        if (room) socket.emit(room.leave, room.id);
      };
    });
  }

  private connect() {
    const token = this.auth.token();
    if (!token) return undefined;
    if (!this.socket) {
      this.token = token;
      this.socket = io(API_ORIGIN, { auth: { token } });
    }
    return this.socket;
  }

  private close() {
    this.socket?.disconnect();
    this.socket = undefined;
    this.token = null;
  }
}
