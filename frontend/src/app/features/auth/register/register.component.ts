import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { mensajeError } from '../../../core/api';
import { AuthService } from '../../../core/services/auth.service';
import { clavesCoinciden } from '../../../core/validators/claves.validator';
import {
  rutValidator,
  formatearRut,
} from '../../../core/validators/rut.validator';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css',
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly enviando = signal(false);
  readonly errorServidor = signal<string | null>(null);

  readonly form = this.fb.group(
    {
      rut: ['', [Validators.required, rutValidator()]],
      correo: ['', [Validators.email]],
      clave: ['', [Validators.required, Validators.minLength(8)]],
      claveConfirmacion: ['', Validators.required],
    },
    { validators: clavesCoinciden('clave', 'claveConfirmacion', 'clavesNoCoinciden') },
  );

  onRutInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.form.controls.rut.setValue(formatearRut(input.value), {
      emitEvent: false,
    });
  }

  invalido(campo: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[campo];
    return c.touched && c.invalid;
  }

  crearCuenta(): void {
    this.errorServidor.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.enviando.set(true);
    const datos = this.form.getRawValue();

    this.auth
      .activarCuenta({ rut: datos.rut!, correo: datos.correo || undefined, clave: datos.clave! })
      .subscribe({
        next: (usuario) => {
          this.enviando.set(false);
          this.auth.usuarioActual.set(usuario);
          this.router.navigateByUrl(this.auth.rutaInicio(usuario.rol));
        },
        error: (err) => {
          this.enviando.set(false);
          this.errorServidor.set(mensajeError(err, err?.message || 'No fue posible activar la cuenta.'));
        },
      });
  }
}
