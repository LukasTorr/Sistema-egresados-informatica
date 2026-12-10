import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { fechaHora } from '../../gestion/actividades/actividades.model';

interface EncuestaEgresado {
  id_encuesta: number;
  titulo: string;
  descripcion: string | null;
  modalidad: 'PLATAFORMA' | 'FORMS';
  url_forms: string | null;
  fecha_cierre: string | null;
  respondida: boolean;
  disponible_para_responder: boolean;
  actividad: { id_actividad: number; nombre: string } | null;
  _count: { preguntas: number };
}

@Component({
  selector: 'app-mis-encuestas',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="head">
      <h1 class="head__title">Encuestas</h1>
      <p class="head__subtitle">Tu opinión ayuda a la carrera en su proceso de acreditación</p>
    </header>

    @if (error()) {
      <div class="alert alert--error" role="alert">{{ error() }}</div>
    }

    @for (e of encuestas(); track e.id_encuesta) {
      <article class="card encuesta">
        <div class="head--fila">
          <div>
            <h2 class="card__title">{{ e.titulo }}</h2>
            <p class="texto-suave">
              @if (e.actividad) { {{ e.actividad.nombre }} · }
              {{ e.modalidad === 'FORMS' ? 'Google Forms' : e._count.preguntas + ' pregunta(s)' }}
              @if (e.fecha_cierre) { · cierra {{ fechaHora(e.fecha_cierre) }} }
            </p>
          </div>
          @if (e.respondida) {
            <span class="estado">Respondida</span>
          } @else if (e.modalidad === 'FORMS') {
            <a class="btn btn--primary" [href]="e.url_forms" target="_blank" rel="noopener">Responder en Google Forms</a>
          } @else if (!e.disponible_para_responder) {
            <span class="texto-suave" role="status">Disponible al finalizar la actividad</span>
          } @else {
            <a class="btn btn--primary" [routerLink]="[e.id_encuesta]">Responder</a>
          }
        </div>
        @if (e.descripcion) { <p class="texto">{{ e.descripcion }}</p> }
      </article>
    } @empty {
      <p class="texto-suave">No hay encuestas abiertas por ahora.</p>
    }
  `,
  styles: [`.encuesta { margin-bottom: 12px; }`],
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../../gestion/gestion.css'],
})
export class MisEncuestasComponent {
  private readonly http = inject(HttpClient);

  readonly fechaHora = fechaHora;
  readonly encuestas = signal<EncuestaEgresado[]>([]);
  readonly error = signal<string | null>(null);

  constructor() {
    this.http.get<EncuestaEgresado[]>(`${API_URL}/encuestas`).subscribe({
      next: (lista) => this.encuestas.set(lista),
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar las encuestas.')),
    });
  }
}
