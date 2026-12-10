import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { etiquetaTipo, fechaHora } from '../actividades/actividades.model';

interface InformeResumen {
  id_informe: number;
  objetivo: string;
  total_inscritos: number;
  total_asistentes: number;
  porcentaje_asistencia: string;
  fecha_actualizacion: string;
  fecha_cierre: string | null;
  actividad: { id_actividad: number; nombre: string; tipo: string; fecha_inicio: string; lugar: string | null };
  _count: { archivos: number };
}

@Component({
  selector: 'app-informes',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="head">
      <h1 class="head__title">Informes de cierre</h1>
      <p class="head__subtitle">Objetivo, flujo y asistencia de cada actividad, con su PDF y evidencias</p>
    </header>

    @if (error()) {
      <div class="alert alert--error" role="alert">{{ error() }}</div>
    }

    <section class="card">
      <div class="tabla-wrap">
        <table class="tabla">
          <thead>
            <tr>
              <th>Actividad</th>
              <th>Fecha</th>
              <th>Estado</th>
              <th>Asistencia</th>
              <th>Archivos</th>
              <th>Actualizado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (i of informes(); track i.id_informe) {
              <tr>
                <td>
                  <a [routerLink]="['../actividades', i.actividad.id_actividad]">{{ i.actividad.nombre }}</a>
                  <br /><span class="texto-suave">{{ etiquetaTipo(i.actividad.tipo) }}</span>
                </td>
                <td>{{ fechaHora(i.actividad.fecha_inicio) }}</td>
                <td>
                  @if (i.fecha_cierre) {
                    Cerrado el {{ fechaHora(i.fecha_cierre) }}
                  } @else {
                    Abierto
                  }
                </td>
                <td>
                  {{ i.total_asistentes }} de {{ i.total_inscritos }} ({{ porcentaje(i) }}%)
                  <div class="barra"><div class="barra__relleno" [style.width.%]="porcentaje(i)"></div></div>
                </td>
                <td>{{ i._count.archivos }}</td>
                <td>{{ fechaHora(i.fecha_actualizacion) }}</td>
                <td class="tabla__accion">
                  <a class="btn-tabla" [routerLink]="['../actividades', i.actividad.id_actividad, 'informe']">Ver informe</a>
                  <a class="btn-tabla" [routerLink]="['../actividades', i.actividad.id_actividad]">Abrir</a>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="tabla__vacia">
                  Aún no hay informes. Se crean desde cada <a routerLink="../actividades">actividad</a>.
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../gestion.css'],
})
export class InformesComponent {
  private readonly http = inject(HttpClient);

  readonly etiquetaTipo = etiquetaTipo;
  readonly fechaHora = fechaHora;
  readonly informes = signal<InformeResumen[]>([]);
  readonly error = signal<string | null>(null);

  constructor() {
    this.http.get<InformeResumen[]>(`${API_URL}/actividades/informes`).subscribe({
      next: (lista) => this.informes.set(lista),
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar los informes.')),
    });
  }

  porcentaje(i: InformeResumen): number {
    return Math.round(Number(i.porcentaje_asistencia));
  }
}
