import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';

interface ResultadoPregunta {
  id_pregunta: number;
  orden: number;
  enunciado: string;
  tipo: 'TEXTO' | 'SI_NO' | 'ESCALA' | 'OPCION_MULTIPLE';
  conteo?: { opcion: string; cantidad: number }[];
  promedio?: number;
  textos?: string[];
}

interface Resultados {
  id_encuesta: number;
  titulo: string;
  modalidad: 'PLATAFORMA' | 'FORMS';
  url_forms: string | null;
  total_respuestas: number;
  preguntas: ResultadoPregunta[];
}

@Component({
  selector: 'app-resultados-encuesta',
  standalone: true,
  imports: [RouterLink],
  template: `
    <p class="volver"><a routerLink="..">← Volver a encuestas</a></p>
    @if (error()) {
      <div class="alert alert--error" role="alert">{{ error() }}</div>
    }
    @if (r(); as r) {
      <header class="head">
        <h1 class="head__title">{{ r.titulo }}</h1>
        <p class="head__subtitle">
          {{ r.modalidad === 'FORMS' ? 'Encuesta en Google Forms' : r.total_respuestas + ' respuesta(s) en la plataforma' }}
        </p>
      </header>

      @if (r.modalidad === 'FORMS') {
        <section class="card">
          <p class="texto">Las respuestas de esta encuesta se revisan directamente en Google Forms.</p>
          <div class="acciones acciones--inicio">
            <a class="btn btn--primary" [href]="r.url_forms" target="_blank" rel="noopener">Abrir Google Forms</a>
          </div>
        </section>
      } @else {
        @for (p of r.preguntas; track p.id_pregunta) {
          <section class="card">
            <h2 class="card__title">{{ p.orden }}. {{ p.enunciado }}</h2>
            @if (p.tipo === 'TEXTO') {
              <ul class="lista-simple">
                @for (t of p.textos; track $index) {
                  <li class="respuesta-texto">{{ t }}</li>
                } @empty {
                  <li class="texto-suave">Sin respuestas.</li>
                }
              </ul>
            } @else {
              @if (p.promedio !== undefined) {
                <p class="texto-suave">Promedio: <strong>{{ p.promedio }}</strong> de 5</p>
              }
              <div class="barras">
                @for (c of p.conteo; track c.opcion) {
                  <div class="barras__fila">
                    <span class="barras__etiqueta">{{ c.opcion === 'SI' ? 'Sí' : c.opcion === 'NO' ? 'No' : c.opcion }}</span>
                    <div class="barra"><div class="barra__relleno" [style.width.%]="pct(c.cantidad)"></div></div>
                    <span class="barras__valor">{{ c.cantidad }} ({{ pct(c.cantidad) }}%)</span>
                  </div>
                }
              </div>
            }
          </section>
        }
      }
    }
  `,
  styles: [
    `
      .barras { display: flex; flex-direction: column; gap: 8px; }
      .barras__fila { display: grid; grid-template-columns: minmax(80px, 200px) 1fr 90px; align-items: center; gap: 10px; font-size: 0.8rem; color: var(--p-ink); }
      .barras__valor { text-align: right; color: var(--p-muted); }
      .respuesta-texto { background: var(--p-surface-2); border-radius: 6px; padding: 8px 10px; }
    `,
  ],
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../gestion.css'],
})
export class ResultadosEncuestaComponent {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly r = signal<Resultados | null>(null);
  readonly error = signal<string | null>(null);

  constructor() {
    const id = this.route.snapshot.paramMap.get('id');
    this.http.get<Resultados>(`${API_URL}/encuestas/${id}/resultados`).subscribe({
      next: (r) => this.r.set(r),
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar los resultados.')),
    });
  }

  pct(cantidad: number): number {
    const total = this.r()?.total_respuestas ?? 0;
    return total ? Math.round((cantidad / total) * 100) : 0;
  }
}
