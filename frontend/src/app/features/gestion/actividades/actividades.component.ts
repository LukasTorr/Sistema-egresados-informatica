import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { Actividad, TIPOS_ACTIVIDAD, etiquetaTipo, fechaHora } from './actividades.model';

@Component({
  selector: 'app-actividades',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './actividades.component.html',
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../gestion.css'],
})
export class ActividadesComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);

  readonly tipos = TIPOS_ACTIVIDAD;
  readonly etiquetaTipo = etiquetaTipo;
  readonly fechaHora = fechaHora;

  readonly actividades = signal<Actividad[]>([]);
  readonly mostrarFormulario = signal(false);
  readonly enviando = signal(false);
  readonly intentoFallido = signal(false);
  readonly mensajeOk = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(150)]],
    objetivo: ['', Validators.required],
    tipo: ['ENCUENTRO_EGRESADOS', Validators.required],
    lugar: [''],
    fecha_inicio: ['', Validators.required],
    fecha_termino: [''],
    descripcion: [''],
    cupo: [null as number | null, [Validators.min(1)]],
  });

  constructor() {
    this.cargar();
  }

  invalido(campo: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || this.intentoFallido());
  }

  esPasada(a: Actividad): boolean {
    return new Date(a.fecha_termino ?? a.fecha_inicio) < new Date();
  }

  crear(): void {
    this.mensajeOk.set(null);
    this.error.set(null);
    if (this.form.invalid) {
      this.intentoFallido.set(true);
      return;
    }
    const v = this.form.getRawValue();
    this.enviando.set(true);
    this.http
      .post<Actividad>(`${API_URL}/actividades`, {
        ...v,
        lugar: v.lugar || undefined,
        descripcion: v.descripcion || undefined,
        cupo: v.cupo || undefined,
        fecha_inicio: new Date(v.fecha_inicio).toISOString(),
        fecha_termino: v.fecha_termino ? new Date(v.fecha_termino).toISOString() : undefined,
      })
      .subscribe({
        next: (a) => {
          this.enviando.set(false);
          this.intentoFallido.set(false);
          this.form.reset();
          this.mostrarFormulario.set(false);
          this.mensajeOk.set(
            `Actividad «${a.nombre}» creada y visible para los egresados. Su código de asistencia es ${a.codigo_asistencia}.`,
          );
          this.cargar();
        },
        error: (err) => {
          this.enviando.set(false);
          this.error.set(mensajeError(err, 'No fue posible crear la actividad.'));
        },
      });
  }

  private cargar(): void {
    this.http.get<Actividad[]>(`${API_URL}/actividades`).subscribe({
      next: (lista) => this.actividades.set(lista),
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar las actividades.')),
    });
  }
}
