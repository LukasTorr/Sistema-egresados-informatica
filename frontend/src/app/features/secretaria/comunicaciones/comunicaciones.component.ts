import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';

import { API_URL, mensajeError } from '../../../core/api';
import { fechaCorta } from '../../../core/formato';
import { CatalogosService, Carrera } from '../../../core/services/catalogos.service';
import { NotificacionesService } from '../../../core/services/notificaciones.service';

interface Comunicacion {
  id_comunicacion: number;
  titulo: string;
  contenido: string;
  fecha_publicacion: string;
  total_destinatarios: number;
  carrera: Carrera | null;
  anio_titulacion_desde: number | null;
  anio_titulacion_hasta: number | null;
  anio_egreso_desde: number | null;
  anio_egreso_hasta: number | null;
  canal: 'PORTAL' | 'CORREO' | 'PORTAL_Y_CORREO';
  correos_enviados: number;
  tipo_destino: 'GENERAL' | 'ACTIVIDAD' | 'SESION' | 'OFERTA' | 'ENCUESTA';
  id_destino: number | null;
}

type TipoDestino = Comunicacion['tipo_destino'];

interface OpcionDestino {
  id: number;
  tipo: TipoDestino;
  etiqueta: string;
}

interface RecursoDestino {
  id_actividad?: number;
  id_sesion?: number;
  id_oferta?: number;
  id_encuesta?: number;
  nombre?: string;
  titulo?: string;
  empresa?: string;
  sesiones?: { id_sesion: number; titulo: string }[];
}

function rangoValido(group: AbstractControl): ValidationErrors | null {
  const desde = Number(group.get('anio_titulacion_desde')?.value) || 0;
  const hasta = Number(group.get('anio_titulacion_hasta')?.value) || 0;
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

  readonly carreras = inject(CatalogosService).carreras;
  readonly publicadas = signal<Comunicacion[]>([]);
  readonly enviando = signal(false);
  readonly intentoFallido = signal(false);
  readonly mensajeOk = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly correoHabilitado = signal(false);
  readonly destinos = signal<OpcionDestino[]>([]);

  readonly form = this.fb.nonNullable.group(
    {
      titulo: ['', [Validators.required, Validators.maxLength(150)]],
      contenido: ['', Validators.required],
      id_carrera: [''],
      anio_titulacion_desde: [''],
      anio_titulacion_hasta: [''],
      canal: ['PORTAL'],
      tipo_destino: ['GENERAL' as TipoDestino],
      id_destino: [''],
    },
    { validators: rangoValido },
  );

  constructor() {
    this.http
      .get<{ correo_habilitado: boolean }>(`${API_URL}/comunicaciones/canales`)
      .subscribe((c) => this.correoHabilitado.set(c.correo_habilitado));
    this.cargarPublicadas();
    this.cargarDestinos();
  }

  invalido(campo: 'titulo' | 'contenido'): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || this.intentoFallido());
  }

  destinatarios(c: Comunicacion): string {
    const filtros = [
      c.carrera?.nombre,
      this.rango(c.anio_titulacion_desde, c.anio_titulacion_hasta, 'titulación'),
      this.rango(c.anio_egreso_desde, c.anio_egreso_hasta, 'egreso'),
    ].filter(Boolean);
    return filtros.length ? filtros.join(' · ') : 'Todos los egresados';
  }

  rango(desde: number | null, hasta: number | null, tipo: string): string | null {
    if (desde && hasta) return desde === hasta ? `${tipo} ${desde}` : `${tipo} ${desde}–${hasta}`;
    if (desde) return `${tipo} desde ${desde}`;
    if (hasta) return `${tipo} hasta ${hasta}`;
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
    if (v.tipo_destino !== 'GENERAL' && !v.id_destino) {
      this.error.set('Selecciona el recurso de destino para la notificación.');
      this.intentoFallido.set(true);
      return;
    }
    this.enviando.set(true);
    this.http
      .post<Comunicacion>(`${API_URL}/comunicaciones`, {
        titulo: v.titulo,
        contenido: v.contenido,
        id_carrera: v.id_carrera ? Number(v.id_carrera) : undefined,
        anio_titulacion_desde: v.anio_titulacion_desde ? Number(v.anio_titulacion_desde) : undefined,
        anio_titulacion_hasta: v.anio_titulacion_hasta ? Number(v.anio_titulacion_hasta) : undefined,
        canal: v.canal,
        tipo_destino: v.tipo_destino,
        id_destino: v.tipo_destino === 'GENERAL' ? undefined : Number(v.id_destino),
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

  opcionesDestino(): OpcionDestino[] {
    const tipo = this.form.controls.tipo_destino.value;
    return this.destinos().filter((destino) => destino.tipo === tipo);
  }

  cambiarTipoDestino(tipo: string): void {
    this.form.controls.tipo_destino.setValue(tipo as TipoDestino);
    this.form.controls.id_destino.setValue('');
  }

  private cargarDestinos(): void {
    this.http.get<RecursoDestino[]>(`${API_URL}/actividades`).subscribe({
      next: (actividades) =>
        this.destinos.update((lista) => [
          ...lista.filter((d) => d.tipo !== 'ACTIVIDAD' && d.tipo !== 'SESION'),
          ...actividades.flatMap((actividad) => [
            ...(actividad.id_actividad
              ? [{
                  id: actividad.id_actividad,
                  tipo: 'ACTIVIDAD' as const,
                  etiqueta: actividad.nombre ?? `Actividad ${actividad.id_actividad}`,
                }]
              : []),
            ...(actividad.sesiones ?? []).map((sesion) => ({
              id: sesion.id_sesion,
              tipo: 'SESION' as const,
              etiqueta: `${actividad.nombre ?? 'Actividad'} · ${sesion.titulo}`,
            })),
          ]),
        ]),
      error: (err) => this.error.set(mensajeError(err, 'No se pudieron cargar las actividades para los destinos.')),
    });
    this.http
      .get<{ datos: RecursoDestino[] }>(`${API_URL}/ofertas`, { params: { por_pagina: 100, todas: true } })
      .subscribe({
        next: (pagina) =>
          this.destinos.update((lista) => [
            ...lista.filter((d) => d.tipo !== 'OFERTA'),
            ...pagina.datos.flatMap((oferta) =>
              oferta.id_oferta
                ? [{
                    id: oferta.id_oferta,
                    tipo: 'OFERTA' as const,
                    etiqueta: `${oferta.titulo ?? 'Oferta'} · ${oferta.empresa ?? ''}`,
                  }]
                : [],
            ),
          ]),
        error: (err) => this.error.set(mensajeError(err, 'No se pudieron cargar las ofertas para los destinos.')),
      });
    this.http.get<RecursoDestino[]>(`${API_URL}/encuestas`).subscribe({
      next: (encuestas) =>
        this.destinos.update((lista) => [
          ...lista.filter((d) => d.tipo !== 'ENCUESTA'),
          ...encuestas.flatMap((encuesta) =>
            encuesta.id_encuesta
              ? [{
                  id: encuesta.id_encuesta,
                  tipo: 'ENCUESTA' as const,
                  etiqueta: encuesta.titulo ?? `Encuesta ${encuesta.id_encuesta}`,
                }]
              : [],
          ),
        ]),
      error: (err) => this.error.set(mensajeError(err, 'No se pudieron cargar las encuestas para los destinos.')),
    });
  }
}
