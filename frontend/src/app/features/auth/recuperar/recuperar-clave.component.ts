import { HttpClient } from '@angular/common/http';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { AuthService } from '../../../core/services/auth.service';
import { clavesCoinciden } from '../../../core/validators/claves.validator';
import { formatearUsuario } from '../../../core/validators/rut.validator';

const ESPERA_REENVIO_SEG = 60;

// "¿Olvidaste tu contraseña?": 1) se pide un código de 6 dígitos al correo; 2) con el código se elige una nueva.
@Component({
  selector: 'app-recuperar-clave',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  styleUrls: ['../register/register.component.css'],
  styles: `
    .alert--ok { background: #e8f5ee; border: 1px solid #9fd3b4; color: #1d6b3f; }
    .codigo { font-size: 1.4rem; letter-spacing: 0.5rem; text-align: center; font-variant-numeric: tabular-nums; }
    .enlaces { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; margin-top: 1rem; font-size: 0.9rem; }
    .enlace { background: none; border: 0; padding: 0; color: var(--color-primario, #1a4f8b); cursor: pointer; text-decoration: underline; font: inherit; }
    .enlace:disabled { color: #888; cursor: default; text-decoration: none; }
  `,
  template: `
    <div class="auth-screen">
      <aside class="auth-side">
        <div class="auth-side__brand">
          <img class="auth-side__escudo" src="escudo-uta.png" alt="Escudo de la Universidad de Tarapacá" width="124" height="178" />
          <div>
            <p class="auth-side__uni">Universidad de Tarapacá</p>
            <p class="auth-side__dept">Depto. de Ingeniería en Computación e Informática</p>
          </div>
        </div>
        <div class="auth-side__titulo">
          <h1 class="auth-side__title">Sistema de Seguimiento<br />de Egresados</h1>
          <p class="auth-side__lema">Carrera de Ingeniería Civil en Computación e Informática</p>
        </div>
      </aside>

      <section class="auth-panel">
        <div class="auth-panel__card">
          <img class="auth-panel__logo" src="logo-icci.png" alt="Ingeniería en Computación e Informática" width="640" height="197" />
          <h2 class="auth-panel__title">Recuperar contraseña</h2>

          @if (paso() === 'solicitar') {
            <p class="auth-panel__subtitle">
              Ingresa el correo o RUT de tu cuenta y te enviaremos un código de verificación a tu correo.
            </p>
            <form [formGroup]="solicitud" (ngSubmit)="enviarCodigo()" novalidate>
              @if (error()) { <div class="alert alert--error" role="alert">{{ error() }}</div> }
              <div class="field" [class.field--error]="solicitud.controls.usuario.invalid && solicitud.controls.usuario.touched">
                <label for="usuario">Correo o RUT</label>
                <input id="usuario" type="text" formControlName="usuario" autocomplete="username"
                  placeholder="nombre&#64;correo.cl o 12.345.678-9" (input)="formatear($event)" />
                @if (solicitud.controls.usuario.invalid && solicitud.controls.usuario.touched) {
                  <span class="field__hint">Ingresa tu correo o RUT</span>
                }
              </div>
              <button type="submit" class="btn btn--primary" [disabled]="enviando()">
                {{ enviando() ? 'Enviando…' : 'Enviar código' }}
              </button>
            </form>
          } @else {
            <p class="auth-panel__subtitle">
              Si <strong>{{ solicitud.controls.usuario.value }}</strong> corresponde a una cuenta registrada, te enviamos
              un código de 6 dígitos a su correo. Vence en 15 minutos.
            </p>
            <form [formGroup]="confirmacion" (ngSubmit)="cambiar()" novalidate>
              @if (aviso()) { <div class="alert alert--ok" role="status">{{ aviso() }}</div> }
              @if (error()) { <div class="alert alert--error" role="alert">{{ error() }}</div> }

              <div class="field" [class.field--error]="invalido('codigo')">
                <label for="codigo">Código de verificación</label>
                <input id="codigo" class="codigo" type="text" inputmode="numeric" maxlength="6"
                  autocomplete="one-time-code" formControlName="codigo" placeholder="000000" (input)="soloDigitos($event)" />
                @if (invalido('codigo')) { <span class="field__hint">El código tiene 6 dígitos</span> }
              </div>

              <div class="field" [class.field--error]="invalido('nueva')">
                <label for="nueva">Nueva contraseña</label>
                <input id="nueva" type="password" formControlName="nueva" autocomplete="new-password" />
                @if (invalido('nueva')) { <span class="field__hint">Mínimo 8 caracteres</span> }
              </div>

              <div class="field" [class.field--error]="confirmacion.hasError('noCoinciden') && confirmacion.controls.repetir.touched">
                <label for="repetir">Repite la nueva contraseña</label>
                <input id="repetir" type="password" formControlName="repetir" autocomplete="new-password" />
                @if (confirmacion.hasError('noCoinciden') && confirmacion.controls.repetir.touched) {
                  <span class="field__hint">Las contraseñas no coinciden</span>
                }
              </div>

              <button type="submit" class="btn btn--primary" [disabled]="enviando()">
                {{ enviando() ? 'Guardando…' : 'Cambiar contraseña e ingresar' }}
              </button>

              <div class="enlaces">
                <button type="button" class="enlace" [disabled]="espera() > 0 || enviando()" (click)="enviarCodigo(true)">
                  {{ espera() > 0 ? 'Reenviar código en ' + espera() + ' s' : 'Reenviar código' }}
                </button>
                <button type="button" class="enlace" (click)="volver()">Usar otro correo o RUT</button>
              </div>
            </form>
          }

          <p class="auth-panel__footnote">
            ¿La recordaste? <a routerLink="/login">Volver a iniciar sesión</a>
          </p>
        </div>
      </section>
    </div>
  `,
})
export class RecuperarClaveComponent implements OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly paso = signal<'solicitar' | 'confirmar'>('solicitar');
  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly espera = signal(0);
  readonly intentoFallido = signal(false);
  private temporizador?: ReturnType<typeof setInterval>;

  readonly solicitud = this.fb.nonNullable.group({ usuario: ['', Validators.required] });

  readonly confirmacion = this.fb.nonNullable.group(
    {
      codigo: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
      nueva: ['', [Validators.required, Validators.minLength(8)]],
      repetir: ['', Validators.required],
    },
    { validators: clavesCoinciden('nueva', 'repetir') },
  );

  ngOnDestroy(): void {
    clearInterval(this.temporizador);
  }

  formatear(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    this.solicitud.controls.usuario.setValue(formatearUsuario(input.value));
  }

  soloDigitos(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    this.confirmacion.controls.codigo.setValue(input.value.replace(/\D/g, '').slice(0, 6));
  }

  invalido(campo: 'codigo' | 'nueva' | 'repetir'): boolean {
    const c = this.confirmacion.controls[campo];
    return c.invalid && (c.touched || this.intentoFallido());
  }

  enviarCodigo(reenvio = false): void {
    this.error.set(null);
    this.aviso.set(null);
    if (this.solicitud.invalid) {
      this.solicitud.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.http
      .post<{ mensaje: string }>(`${API_URL}/auth/recuperar-contrasena`, {
        usuario: this.solicitud.controls.usuario.value.trim(),
      })
      .subscribe({
        next: () => {
          this.enviando.set(false);
          this.paso.set('confirmar');
          if (reenvio) this.aviso.set('Te enviamos un código nuevo. El anterior ya no sirve.');
          this.iniciarEspera();
        },
        error: (err) => {
          this.enviando.set(false);
          this.error.set(mensajeError(err, 'No fue posible enviar el código. Intenta de nuevo.'));
        },
      });
  }

  cambiar(): void {
    this.error.set(null);
    this.aviso.set(null);
    if (this.confirmacion.invalid) {
      this.intentoFallido.set(true);
      this.confirmacion.markAllAsTouched();
      return;
    }
    const usuario = this.solicitud.controls.usuario.value.trim();
    const { codigo, nueva } = this.confirmacion.getRawValue();
    this.enviando.set(true);
    this.http
      .post(`${API_URL}/auth/recuperar-contrasena/confirmar`, { usuario, codigo, contrasena_nueva: nueva })
      .subscribe({
        next: () => {
          // Con la contraseña nueva se inicia sesión de inmediato.
          this.auth.login({ usuario, clave: nueva }).subscribe({
            next: (u) => {
              this.auth.usuarioActual.set(u);
              this.router.navigateByUrl(this.auth.rutaInicio(u.rol));
            },
            error: () => this.router.navigateByUrl('/login'),
          });
        },
        error: (err) => {
          this.enviando.set(false);
          this.confirmacion.controls.codigo.reset('');
          this.error.set(mensajeError(err, 'No fue posible cambiar la contraseña.'));
        },
      });
  }

  volver(): void {
    this.paso.set('solicitar');
    this.error.set(null);
    this.aviso.set(null);
    this.confirmacion.reset();
    this.intentoFallido.set(false);
  }

  private iniciarEspera(): void {
    clearInterval(this.temporizador);
    this.espera.set(ESPERA_REENVIO_SEG);
    this.temporizador = setInterval(() => {
      this.espera.update((s) => Math.max(0, s - 1));
      if (this.espera() === 0) clearInterval(this.temporizador);
    }, 1000);
  }
}
