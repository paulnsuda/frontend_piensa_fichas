import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, tap } from 'rxjs';
import { environment } from '../../environments/environment';

export type Rol = 'admin' | 'profesor' | 'estudiante';

export interface CursoResumen {
  id: number;
  nombre: string;
  paralelo: string;
  periodo: string;
}

/** Usuario de la sesión, tal como lo devuelve GET /auth/me. */
export interface UsuarioActual {
  id: number;
  email: string;
  nombre: string;
  fotoUrl: string | null;
  rol: Rol;
  createdAt?: string;
  curso: CursoResumen | null;
}

export interface LoginResponse {
  access_token: string;
  user: UsuarioActual;
}

@Injectable({ providedIn: 'root' })
export class AuthService {

  private readonly TOKEN_KEY = 'token';
  private readonly BASE = environment.apiUrl;

  /**
   * Fuente de verdad del usuario (nombre, rol, curso). El JWT solo indica si hay sesión;
   * rol y curso salen siempre de /auth/me para reflejar los cambios que haga el admin.
   */
  private readonly _usuario = signal<UsuarioActual | null>(null);
  readonly usuario = this._usuario.asReadonly();
  readonly rol = computed<Rol | null>(() => this._usuario()?.rol ?? null);
  readonly nombre = computed(() => this._usuario()?.nombre ?? '');
  readonly curso = computed(() => this._usuario()?.curso ?? null);
  readonly esAdmin = computed(() => this.rol() === 'admin');
  readonly esProfesor = computed(() => this.rol() === 'profesor');
  readonly esEstudiante = computed(() => this.rol() === 'estudiante');
  /** Estudiante que aún no eligió curso: debe pasar por /elegir-curso. */
  readonly necesitaCurso = computed(() => this.esEstudiante() && !this.curso());

  private meEnCurso$: Observable<UsuarioActual | null> | null = null;

  constructor(private http: HttpClient,
              private router: Router) {
    localStorage.removeItem('usuario'); // copia local de la Fase 2, ya no se usa
  }

  /* --------------- end-points --------------- */

  /** Envía el ID token de Google, guarda el JWT y carga el usuario con /auth/me. */
  loginConGoogle(credential: string): Observable<UsuarioActual | null> {
    return this.iniciarSesion('/auth/google', { credential });
  }

  /** SOLO desarrollo local: requiere DEV_LOGIN en el backend. */
  devLogin(email: string, rol?: string, nombre?: string): Observable<UsuarioActual | null> {
    return this.iniciarSesion('/auth/dev-login', { email, rol, nombre });
  }

  /** Flujo común de todo login: pide el JWT, lo guarda y carga el usuario. */
  private iniciarSesion(ruta: string, body: object): Observable<UsuarioActual | null> {
    return this.http
      .post<LoginResponse>(`${this.BASE}${ruta}`, body)
      .pipe(
        tap(res => localStorage.setItem(this.TOKEN_KEY, res.access_token)),
        switchMap(() => this.cargarUsuario()),
      );
  }

  /**
   * GET /auth/me → actualiza el signal. Comparte la petición si ya hay una en curso.
   * Si falla devuelve null (un 401 cierra la sesión desde el interceptor).
   */
  cargarUsuario(): Observable<UsuarioActual | null> {
    if (!this.isLoggedIn()) {
      this._usuario.set(null);
      return of(null);
    }
    if (!this.meEnCurso$) {
      this.meEnCurso$ = this.http.get<UsuarioActual>(`${this.BASE}/auth/me`).pipe(
        tap(u => this._usuario.set(u)),
        catchError(() => of(null)),
        finalize(() => this.meEnCurso$ = null),
        shareReplay(1),
      );
    }
    return this.meEnCurso$;
  }

  /** Devuelve el usuario ya cargado o lo carga (lo usan los guards). */
  asegurarUsuario(): Observable<UsuarioActual | null> {
    const actual = this._usuario();
    return actual && this.isLoggedIn() ? of(actual) : this.cargarUsuario();
  }

  /** Para guards: true si hay sesión y el usuario está cargado. */
  sesionLista(): Observable<boolean> {
    return this.asegurarUsuario().pipe(map(u => !!u));
  }

  /* --------------- sesión --------------- */
  logout(): void {
    this.limpiarSesion();
    this.router.navigateByUrl('/login');
  }

  /** Borra token y usuario sin navegar (lo usan los guards, que devuelven su propio UrlTree). */
  limpiarSesion(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    this._usuario.set(null);
    if (typeof google !== 'undefined' && google.accounts?.id) {
      google.accounts.id.disableAutoSelect();
    }
  }

  /* --------------- getters utils --------------- */
  getToken(): string | null {
    return this.token;
  }

  get token(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  /** Solo verifica que exista un JWT vigente. */
  isLoggedIn(): boolean {
    const t = this.token;
    return !!t && this.isTokenValid(t);
  }

  getUserRole(): Rol | null {
    return this.rol();
  }

  getUserId(): number | null {
    return this._usuario()?.id ?? null;
  }

  getNombre(): string {
    return this.nombre();
  }

  isAdmin(): boolean {
    return this.esAdmin();
  }

  isProfesor(): boolean {
    return this.esProfesor();
  }

  isEstudiante(): boolean {
    return this.esEstudiante();
  }

  /* --------------- privados --------------- */

  /** Decodifica el payload de un JWT (base64url -> base64 -> JSON). */
  private decodePayload(token: string): any | null {
    try {
      const [, payload] = token.split('.');
      if (!payload) { return null; }
      let base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
      const pad = base64.length % 4;
      if (pad) { base64 += '='.repeat(4 - pad); }
      return JSON.parse(atob(base64));
    } catch { return null; }
  }

  private isTokenValid(token: string): boolean {
    const payload = this.decodePayload(token);
    if (!payload || typeof payload.exp !== 'number') { return false; }
    return payload.exp * 1000 > Date.now();
  }
}
