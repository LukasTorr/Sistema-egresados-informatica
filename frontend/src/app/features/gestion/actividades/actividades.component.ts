import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { Actividad, TIPOS_ACTIVIDAD, etiquetaTipo, fechaHora } from './actividades.model';

@Component({
  selector: 'app-actividades',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './actividades.component.html',
  styles: [
    `
      .sesiones { margin-top: 20px; }
      .sesion-form { border: 1px solid var(--p-border); border-radius: 10px; padding: 14px; margin-top: 12px; }
      .notificacion-check {
        display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; flex-wrap: wrap;
        color: var(--p-ink); font-size: 0.84rem; line-height: 1.4;
      }
      .notificacion-check input[type='checkbox'] {
        flex: 0 0 18px; width: 18px; min-width: 18px; height: 18px; margin: 0; padding: 0;
      }
      .notificacion-check__texto { flex: 1 1 200px; min-width: 0; overflow-wrap: anywhere; }
    `,
  ],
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
    descripcion: [''],
    cupo: [null as number | null, [Validators.min(1)]],
    notificar: [false],
    mensaje_notificacion: [''],
    sesiones: this.fb.array([this.nuevaSesion(1)]),
  });

  constructor() {
    this.cargar();
  }

  invalido(campo: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || this.intentoFallido());
  }

  get sesiones(): FormArray {
    return this.form.controls.sesiones;
  }

  agregarSesion(): void {
    this.sesiones.push(this.nuevaSesion(this.sesiones.length + 1));
  }

  quitarSesion(indice: number): void {
    if (this.sesiones.length > 1) this.sesiones.removeAt(indice);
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
    const { sesiones, ...datos } = v;
    this.enviando.set(true);
    this.http
      .post<Actividad>(`${API_URL}/actividades`, {
        ...datos,
        descripcion: v.descripcion || undefined,
        cupo: v.cupo || undefined,
        sesiones: sesiones.map((sesion) => ({
          titulo: sesion.titulo,
          fecha_inicio: new Date(sesion.fecha_inicio).toISOString(),
          fecha_termino: sesion.fecha_termino ? new Date(sesion.fecha_termino).toISOString() : undefined,
          lugar: sesion.lugar || undefined,
        })),
      })
      .subscribe({
        next: (a) => {
          this.enviando.set(false);
          this.intentoFallido.set(false);
          this.form.reset();
          this.sesiones.clear();
          this.sesiones.push(this.nuevaSesion(1));
          this.mostrarFormulario.set(false);
          const codigos = a.sesiones.map((sesion) => `${sesion.titulo}: ${sesion.codigo_asistencia}`).join(' · ');
          this.mensajeOk.set(
            `Actividad «${a.nombre}» creada.${v.notificar ? ' Se emitió una notificación a los egresados.' : ''} Códigos de asistencia por sesión: ${codigos}.`,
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

  private nuevaSesion(numero: number) {
    return this.fb.nonNullable.group({
      titulo: [`Sesión ${numero}`, [Validators.required, Validators.maxLength(150)]],
      fecha_inicio: ['', Validators.required],
      fecha_termino: [''],
      lugar: [''],
    });
  }
}
