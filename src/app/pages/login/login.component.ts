import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';

import { AuthService } from '../../guards/auth.service';
import { environment } from '../../../environments/environment';

@Component({
  selector   : 'app-login',
  standalone : true,
  imports    : [CommonModule],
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
    this.cargando = true;
    this.error = '';

    this.auth.loginConGoogle(credential).subscribe({
      next : () => {
        this.cargando = false;
        this.router.navigate(['/home']);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando = false;
        if (err.status === 403) {
          this.error = 'Solo puedes ingresar con tu cuenta institucional';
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
