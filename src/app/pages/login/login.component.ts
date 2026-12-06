import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';

import { AuthService, UsuarioActual } from '../../guards/auth.service';
import { environment } from '../../../environments/environment';

@Component({
  selector   : 'app-login',
  standalone : true,
  imports    : [CommonModule, FormsModule],
  templateUrl: './login.component.html',
  styleUrls  : ['./login.component.css']
})
export class LoginComponent implements AfterViewInit, OnDestroy {
  private auth   = inject(AuthService);
  private router = inject(Router);
  private zone   = inject(NgZone);

  @ViewChild('googleBtn', { static: true }) googleBtn!: ElementRef<HTMLDivElement>;

  cargando = false;
  error = '';
  scriptNoDisponible = false;

  // Panel "Modo desarrollo": solo se muestra con environment.devLogin.
  readonly devLogin = environment.devLogin === true;
  readonly usuariosDev = [
    { etiqueta: 'Admin',        email: 'admin.dev@sudamericano.edu.ec', rol: 'admin' },
    { etiqueta: 'Profesor',     email: 'profe.dev@sudamericano.edu.ec', rol: 'profesor' },
    { etiqueta: 'Estudiante 1', email: 'est1.dev@sudamericano.edu.ec',  rol: 'estudiante' },
    { etiqueta: 'Estudiante 2', email: 'est2.dev@sudamericano.edu.ec',  rol: 'estudiante' },
  ];
  devEmail = '';
  devRol = '';

  private intentos = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  ngAfterViewInit(): void {
    if (this.auth.isLoggedIn()) {
      this.router.navigate(['/home']);
      return;
    }
    this.esperarGoogle();
  }

  ngOnDestroy(): void {
    if (this.timer) { clearTimeout(this.timer); }
  }

  /** El script de GSI se carga async: esperamos a que exista `google.accounts.id`. */
  private esperarGoogle(): void {
    if (typeof google !== 'undefined' && google.accounts?.id) {
      this.inicializarGoogle();
      return;
    }
    if (++this.intentos > 50) {          // ~10 s
      this.scriptNoDisponible = true;
      return;
    }
    this.timer = setTimeout(() => this.esperarGoogle(), 200);
  }

  private inicializarGoogle(): void {
    google.accounts.id.initialize({
      client_id: environment.googleClientId,
      callback: (resp) => this.zone.run(() => this.onCredential(resp.credential)),
      auto_select: false,
      cancel_on_tap_outside: true,
      context: 'signin',
    });

    google.accounts.id.renderButton(this.googleBtn.nativeElement, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'signin_with',
      shape: 'pill',
      logo_alignment: 'left',
      width: 300,
      locale: 'es',
    });
  }

  private onCredential(credential: string): void {
    if (!credential) { return; }
    this.ingresar(this.auth.loginConGoogle(credential));
  }

  entrarDev(email: string, rol = ''): void {
    email = email.trim();
    if (!email || this.cargando) { return; }
    this.ingresar(
      this.auth.devLogin(email, rol || undefined),
      'El login de desarrollo no está activo en el backend (DEV_LOGIN)',
    );
  }

  /** Flujo común tras pedir la sesión: redirige o muestra el error. */
  private ingresar(login$: Observable<UsuarioActual | null>, mensaje404 = ''): void {
    this.cargando = true;
    this.error = '';

    login$.subscribe({
      next : (usuario) => {
        this.cargando = false;
        if (!usuario) {
          this.error = 'No se pudo cargar tu perfil. Intenta de nuevo.';
          return;
        }
        // Si es estudiante sin curso, cursoGuard lo envía a /elegir-curso.
        this.router.navigate(['/home']);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando = false;
        if (err.status === 403) {
          this.error = 'Solo puedes ingresar con tu cuenta institucional';
        } else if (err.status === 404 && mensaje404) {
          this.error = mensaje404;
        } else if (err.status === 0) {
          this.error = 'No se pudo conectar con el servidor. Intenta de nuevo.';
        } else {
          const msg = err.error?.message;
          this.error = (Array.isArray(msg) ? msg.join(', ') : msg) || 'No se pudo iniciar sesión.';
        }
      },
    });
  }
}
