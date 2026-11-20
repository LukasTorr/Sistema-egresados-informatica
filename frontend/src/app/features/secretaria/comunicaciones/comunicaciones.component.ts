import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';

import { API_URL, mensajeError } from '../../../core/api';
import { fechaCorta } from '../../../core/formato';
import { CatalogosService, Especialidad } from '../../../core/services/catalogos.service';
import { NotificacionesService } from '../../../core/services/notificaciones.service';

interface Comunicacion {
  id_comunicacion: number;
  titulo: string;
  contenido: string;
  fecha_publicacion: string;
  total_destinatarios: number;
  especialidad: Especialidad | null;
  anio_egreso_desde: number | null;
  anio_egreso_hasta: number | null;
  canal: 'PORTAL' | 'CORREO' | 'PORTAL_Y_CORREO';
  correos_enviados: number;
}

function rangoValido(group: AbstractControl): ValidationErrors | null {
  const desde = Number(group.get('anio_egreso_desde')?.value) || 0;
  const hasta = Number(group.get('anio_egreso_hasta')?.value) || 0;
  return desde && hasta && desde > hasta ? { rangoInvalido: true } : null;
}

@Component({
  selector: 'app-comunicaciones',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './comunicaciones.component.html',
  styleUrls: ['../registrar/registrar-egresado.component.css', './comunicaciones.component.css'],
})
export class ComunicacionesComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly notificaciones = inject(NotificacionesService);

  readonly especialidades = inject(CatalogosService).especialidades;
  readonly publicadas = signal<Comunicacion[]>([]);
  readonly enviando = signal(false);
  readonly intentoFallido = signal(false);
  readonly mensajeOk = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly correoHabilitado = signal(false);

  readonly form = this.fb.nonNullable.group(
    {
      titulo: ['', [Validators.required, Validators.maxLength(150)]],
      contenido: ['', Validators.required],
      id_especialidad: [''],
      anio_egreso_desde: [''],
      anio_egreso_hasta: [''],
      canal: ['PORTAL'],
    },
    { validators: rangoValido },
  );

  constructor() {
    this.http
      .get<{ correo_habilitado: boolean }>(`${API_URL}/comunicaciones/canales`)
      .subscribe((c) => this.correoHabilitado.set(c.correo_habilitado));
    this.cargarPublicadas();
  }

  invalido(campo: 'titulo' | 'contenido'): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || this.intentoFallido());
  }

  destinatarios(c: Comunicacion): string {
    const filtros = [c.especialidad?.nombre, this.rango(c.anio_egreso_desde, c.anio_egreso_hasta)].filter(Boolean);
    return filtros.length ? filtros.join(' · ') : 'Todos los egresados';
  }

  rango(desde: number | null, hasta: number | null): string | null {
    if (desde && hasta) return desde === hasta ? `egreso ${desde}` : `egreso ${desde}–${hasta}`;
    if (desde) return `egreso desde ${desde}`;
    if (hasta) return `egreso hasta ${hasta}`;
    return null;
  }

  readonly fecha = fechaCorta;

  publicar(): void {
    this.mensajeOk.set(null);
    this.error.set(null);
    if (this.form.invalid) {
      this.intentoFallido.set(true);
      return;
    }

    const v = this.form.getRawValue();
    this.enviando.set(true);
    this.http
      .post<Comunicacion>(`${API_URL}/comunicaciones`, {
        titulo: v.titulo,
        contenido: v.contenido,
        id_especialidad: v.id_especialidad ? Number(v.id_especialidad) : undefined,
        anio_egreso_desde: v.anio_egreso_desde ? Number(v.anio_egreso_desde) : undefined,
        anio_egreso_hasta: v.anio_egreso_hasta ? Number(v.anio_egreso_hasta) : undefined,
        canal: v.canal,
      })
      .subscribe({
        next: (c) => {
          this.enviando.set(false);
          this.intentoFallido.set(false);
          this.form.reset();
          const correo = c.canal === 'PORTAL' ? '' : ` Se enviaron ${c.correos_enviados} correo(s).`;
          this.mensajeOk.set(`Comunicación publicada para ${c.total_destinatarios} egresado(s).${correo}`);
          this.cargarPublicadas();
          this.notificaciones.cargar();
        },
        error: (err) => {
          this.enviando.set(false);
          this.error.set(mensajeError(err, 'No fue posible publicar la comunicación.'));
        },
      });
  }

  private cargarPublicadas(): void {
    this.http
      .get<{ datos: Comunicacion[] }>(`${API_URL}/comunicaciones`, { params: { por_pagina: 10 } })
      .subscribe({
        next: (res) => this.publicadas.set(res.datos),
        error: (err) => this.error.set(mensajeError(err, 'No se pudieron cargar las comunicaciones publicadas.')),
      });
  }
}
