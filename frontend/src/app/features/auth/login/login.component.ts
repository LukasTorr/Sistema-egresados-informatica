import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { mensajeError } from '../../../core/api';
import { AuthService } from '../../../core/services/auth.service';
import { formatearUsuario } from '../../../core/validators/rut.validator';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly error = signal<string | null>(null);
  readonly ingresando = signal(false);

  // Si escribe solo números se le da formato de RUT; si es un correo se deja tal cual.
  formatearUsuario(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const formateado = formatearUsuario(input.value);
    if (formateado !== input.value) input.value = formateado;
  }

  ingresar(usuario: string, clave: string): void {
    this.error.set(null);
    this.ingresando.set(true);

    this.auth.login({ usuario, clave }).subscribe({
      next: (usuario) => {
        this.ingresando.set(false);
        this.auth.usuarioActual.set(usuario);
        this.router.navigateByUrl(this.auth.rutaInicio(usuario.rol));
      },
      error: (err) => {
        this.ingresando.set(false);
        this.error.set(err instanceof Error ? err.message : mensajeError(err, 'No fue posible iniciar sesión.'));
      },
    });
  }
}
