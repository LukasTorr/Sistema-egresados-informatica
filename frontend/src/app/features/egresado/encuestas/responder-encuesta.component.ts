import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';

interface Pregunta {
  id_pregunta: number;
  orden: number;
  enunciado: string;
  tipo: 'TEXTO' | 'SI_NO' | 'ESCALA' | 'OPCION_MULTIPLE';
  opciones: string[] | null;
  obligatoria: boolean;
}

interface Encuesta {
  id_encuesta: number;
  titulo: string;
  descripcion: string | null;
  modalidad: 'PLATAFORMA' | 'FORMS';
  url_forms: string | null;
  respondida: boolean;
  preguntas: Pregunta[];
}

@Component({
  selector: 'app-responder-encuesta',
  standalone: true,
  imports: [RouterLink],
  template: `
    <p class="volver"><a routerLink="..">← Volver a encuestas</a></p>
    @if (error()) {
      <div class="alert alert--error" role="alert">{{ error() }}</div>
    }
    @if (encuesta(); as e) {
      <header class="head">
        <h1 class="head__title">{{ e.titulo }}</h1>
        @if (e.descripcion) { <p class="head__subtitle">{{ e.descripcion }}</p> }
      </header>

      @if (e.respondida) {
        <div class="alert alert--ok">Ya respondiste esta encuesta. ¡Gracias!</div>
      } @else if (e.modalidad === 'FORMS') {
        <a class="btn btn--primary" [href]="e.url_forms" target="_blank" rel="noopener">Responder en Google Forms</a>
      } @else {
        <form (submit)="$event.preventDefault(); enviar()" novalidate>
          @for (p of e.preguntas; track p.id_pregunta) {
            <section class="card pregunta">
              <h2 class="card__title">{{ p.orden }}. {{ p.enunciado }} @if (p.obligatoria) { <span class="req">*</span> }</h2>
              @switch (p.tipo) {
                @case ('TEXTO') {
                  <div class="field">
                    <textarea rows="3" [value]="valor(p)" (input)="fijar(p, $any($event.target).value)"></textarea>
                  </div>
                }
                @case ('SI_NO') {
                  <div class="opciones">
                    @for (o of ['SI', 'NO']; track o) {
                      <label class="opcion">
                        <input type="radio" [name]="'p' + p.id_pregunta" [checked]="valor(p) === o" (change)="fijar(p, o)" />
                        {{ o === 'SI' ? 'Sí' : 'No' }}
                      </label>
                    }
                  </div>
                }
                @case ('ESCALA') {
                  <div class="opciones">
                    @for (o of ['1', '2', '3', '4', '5']; track o) {
                      <label class="opcion">
                        <input type="radio" [name]="'p' + p.id_pregunta" [checked]="valor(p) === o" (change)="fijar(p, o)" />
                        {{ o }}
                      </label>
                    }
                    <span class="texto-suave">1 = muy malo · 5 = muy bueno</span>
                  </div>
                }
                @case ('OPCION_MULTIPLE') {
                  <div class="opciones opciones--columna">
                    @for (o of p.opciones ?? []; track o) {
                      <label class="opcion">
                        <input type="radio" [name]="'p' + p.id_pregunta" [checked]="valor(p) === o" (change)="fijar(p, o)" />
                        {{ o }}
                      </label>
                    }
                  </div>
                }
              }
            </section>
          }
          <div class="acciones">
            <button type="submit" class="btn btn--primary" [disabled]="enviando()">
              {{ enviando() ? 'Enviando…' : 'Enviar respuestas' }}
            </button>
          </div>
        </form>
      }
    }
  `,
  styles: [
    `
      .pregunta { margin-bottom: 12px; }
      .req { color: var(--p-danger); }
      .opciones { display: flex; gap: 16px; flex-wrap: wrap; align-items: center; }
      .opciones--columna { flex-direction: column; align-items: flex-start; gap: 8px; }
      .opcion { display: flex; align-items: center; gap: 6px; font-size: 0.85rem; color: var(--p-ink); cursor: pointer; }
    `,
  ],
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../../gestion/gestion.css'],
})
export class ResponderEncuestaComponent {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly encuesta = signal<Encuesta | null>(null);
  readonly error = signal<string | null>(null);
  readonly enviando = signal(false);
  private readonly respuestas = new Map<number, string>();

  private readonly id = this.route.snapshot.paramMap.get('id');

  constructor() {
    this.http.get<Encuesta>(`${API_URL}/encuestas/${this.id}`).subscribe({
      next: (e) => this.encuesta.set(e),
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar la encuesta.')),
    });
  }

  valor(p: Pregunta): string {
    return this.respuestas.get(p.id_pregunta) ?? '';
  }

  fijar(p: Pregunta, valor: string): void {
    this.respuestas.set(p.id_pregunta, valor);
  }

  enviar(): void {
    const e = this.encuesta();
    if (!e) return;
    const faltan = e.preguntas.filter((p) => p.obligatoria && !this.valor(p).trim()).map((p) => p.orden);
    if (faltan.length) {
      this.error.set(`Responde las preguntas obligatorias: ${faltan.join(', ')}.`);
      return;
    }
    this.error.set(null);
    this.enviando.set(true);
    this.http
      .post(`${API_URL}/encuestas/${this.id}/respuestas`, {
        respuestas: [...this.respuestas.entries()]
          .filter(([, valor]) => valor.trim())
          .map(([id_pregunta, valor]) => ({ id_pregunta, valor })),
      })
      .subscribe({
        next: () => {
          this.enviando.set(false);
          this.encuesta.update((x) => (x ? { ...x, respondida: true } : x));
        },
        error: (err) => {
          this.enviando.set(false);
          this.error.set(mensajeError(err, 'No fue posible enviar tus respuestas.'));
        },
      });
  }
}
