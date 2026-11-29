import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap, Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type Rol = 'admin' | 'profesor' | 'estudiante';

export interface UsuarioSesion {
  id: number;
  email: string;
  nombre: string;
  fotoUrl?: string | null;
  rol: Rol;
}

export interface LoginResponse {
  access_token: string;
  user: UsuarioSesion;
}

@Injectable({ providedIn: 'root' })
export class AuthService {

  private readonly TOKEN_KEY = 'token';
  private readonly USER_KEY = 'usuario';
  private readonly BASE = environment.apiUrl;

  constructor(private http: HttpClient,
              private router: Router) {}

  /* --------------- end-points --------------- */

  /** Envía el ID token de Google al backend y guarda el JWT propio de la app. */
  loginConGoogle(credential: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${this.BASE}/auth/google`, { credential })
      .pipe(tap(res => this.guardarSesion(res)));
  }

  /* --------------- sesión --------------- */
  logout(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    if (typeof google !== 'undefined' && google.accounts?.id) {
      google.accounts.id.disableAutoSelect();
    }
    this.router.navigateByUrl('/login');
  }

  /* --------------- getters utils --------------- */
  getToken(): string | null {
    return this.token;
  }

  get token(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  isLoggedIn(): boolean {
    const t = this.token;
    return !!t && this.isTokenValid(t);
  }

  getUserRole(): Rol | null {
    const payload = this.getValidPayload();
    const rol = payload?.rol ?? payload?.role ?? this.getUsuarioGuardado()?.rol ?? null;
    return rol ? (String(rol).toLowerCase() as Rol) : null;
  }

  getUserId(): number | string | null {
    const payload = this.getValidPayload();
    return payload?.sub ?? payload?.id ?? payload?.userId ?? null;
  }

  getNombre(): string {
    if (!this.isLoggedIn()) { return ''; }
    const payload = this.getValidPayload();
    const user = this.getUsuarioGuardado();
    return payload?.nombre ?? payload?.name ?? user?.nombre ?? payload?.email ?? user?.email ?? '';
  }

  isAdmin(): boolean {
    return this.getUserRole() === 'admin';
  }

  isProfesor(): boolean {
    return this.getUserRole() === 'profesor';
  }

  isEstudiante(): boolean {
    return this.getUserRole() === 'estudiante';
  }

  /* --------------- privados --------------- */
  private guardarSesion(res: LoginResponse): void {
    localStorage.setItem(this.TOKEN_KEY, res.access_token);
    if (res.user) {
      localStorage.setItem(this.USER_KEY, JSON.stringify(res.user));
    }
  }

  private getUsuarioGuardado(): UsuarioSesion | null {
    try {
      const raw = localStorage.getItem(this.USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  /** Decodifica el payload de un JWT (base64url -> base64 -> JSON). */
  private decodePayload(token: string): any | null {
    try {
      const [, payload] = token.split('.');
      if (!payload) { return null; }
      let base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
      const pad = base64.length % 4;
      if (pad) { base64 += '='.repeat(4 - pad); }
      // Soporta caracteres UTF-8 en el payload
      const json = decodeURIComponent(
        atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
      );
      return JSON.parse(json);
    } catch { return null; }
  }

  private getValidPayload(): any | null {
    const t = this.token;
    if (!t || !this.isTokenValid(t)) { return null; }
    return this.decodePayload(t);
  }

  private isTokenValid(token: string): boolean {
    const payload = this.decodePayload(token);
    if (!payload || typeof payload.exp !== 'number') { return false; }
    return payload.exp * 1000 > Date.now();
  }
}
