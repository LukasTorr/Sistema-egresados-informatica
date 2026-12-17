import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { API_URL, mensajeError } from '../../../core/api';
import { numero } from '../../../core/formato';
import { AuthService } from '../../../core/services/auth.service';
import { Actividad } from '../../gestion/actividades/actividades.model';

@Component({
  selector: 'app-secretaria-inicio',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './secretaria-inicio.component.html',
  styleUrl: './secretaria-inicio.component.css',
})
export class SecretariaInicioComponent {
  readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);

  readonly metricas = signal([
    { titulo: 'Egresados registrados', valor: '…', detalle: 'En el directorio', tono: 'ok' },
    { titulo: 'Perfiles completos', valor: '…', detalle: '', tono: 'ok' },
    { titulo: 'Perfiles incompletos', valor: '…', detalle: 'Faltan datos por completar', tono: 'warn' },
    { titulo: 'Actividades próximas', valor: '…', detalle: '', tono: 'info' },
  ]);

  readonly error = signal<string | null>(null);

  /** Semestre académico en curso, p. ej. 2026-2. */
  readonly semestre = (() => {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${hoy.getMonth() < 7 ? 1 : 2}`;
  })();

  readonly desactualizados = signal<
    { nombre: string; rut: string; cohorte: string; ultima: string; estado: string; tono: string }[]
  >([]);

  constructor() {
    const contar = (estado?: string) =>
      this.http.get<{ total: number; datos: any[] }>(`${API_URL}/egresados`, {
        params: estado ? { estado_perfil: estado, por_pagina: 5 } : { por_pagina: 1 },
      });

    const fallo = (err: unknown) => this.error.set(mensajeError(err, 'No se pudo cargar parte del resumen.'));

    this.http.get<Actividad[]>(`${API_URL}/actividades`, { params: { proximas: true } }).subscribe({
      next: (lista) => {
        const conEncuesta = lista.filter((a) => a.encuestas.length).length;
        this.metricas.update((m) => [
          ...m.slice(0, 3),
          { ...m[3], valor: String(lista.length), detalle: `${conEncuesta} con encuesta` },
        ]);
        this.actividades.set(
          lista.slice(0, 4).map((a) => {
            const f = new Date(a.fecha_inicio);
            return {
              id: a.id_actividad,
              dia: String(f.getDate()).padStart(2, '0'),
              mes: f.toLocaleDateString('es-CL', { month: 'short' }).replace('.', '').toUpperCase(),
              titulo: a.nombre,
              detalle: [a.lugar, `${a.total_inscritos} inscritos`].filter(Boolean).join(' · '),
            };
          }),
        );
      },
      error: fallo,
    });

    forkJoin([contar(), contar('ACTIVO'), contar('INCOMPLETO')]).subscribe({
      next: ([todos, activos, incompletos]) => {
        const pct = todos.total ? Math.round((activos.total / todos.total) * 100) : 0;
        this.metricas.update((m) => [
          { ...m[0], valor: numero(todos.total) },
          { ...m[1], valor: numero(activos.total), detalle: `${pct}% del directorio` },
          { ...m[2], valor: numero(incompletos.total) },
          m[3],
        ]);
        this.desactualizados.set(
          incompletos.datos.map((e) => ({
            nombre: [e.nombres, e.apellido_paterno, e.apellido_materno].filter(Boolean).join(' '),
            rut: e.rut,
            cohorte: e.anio_titulacion ? String(e.anio_titulacion) : '—',
            ultima: new Date(e.fecha_actualizacion).toLocaleDateString('es-CL'),
            estado: e.situaciones?.length ? 'Perfil incompleto' : 'Sin datos laborales',
            tono: e.situaciones?.length ? 'warn' : 'danger',
          })),
        );
      },
      error: fallo,
    });
  }

  readonly actividades = signal<{ id: number; dia: string; mes: string; titulo: string; detalle: string }[]>([]);

  readonly accesos = [
    { etiqueta: 'Carga masiva de egresados', ruta: 'carga-masiva' },
    { etiqueta: 'Publicar oferta laboral', ruta: 'ofertas' },
    { etiqueta: 'Agendar actividad', ruta: 'actividades' },
    { etiqueta: 'Crear encuesta', ruta: 'encuestas' },
    { etiqueta: 'Ver informes de cierre', ruta: 'informes' },
  ];
}
