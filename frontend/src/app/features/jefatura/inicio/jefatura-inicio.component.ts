import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';

import { API_URL, mensajeError } from '../../../core/api';
import { numero } from '../../../core/formato';

interface Metricas {
  total_egresados: number;
  perfiles_completos: number;
  porcentaje_perfiles_completos: number;
  con_situacion_laboral: number;
  porcentaje_empleabilidad: number;
  participantes_actividades: number;
  porcentaje_participacion: number;
  egresados_encuestados: number;
  porcentaje_respuesta_encuestas: number;
  informes_cierre: number;
  asistencia_promedio: number;
}

interface Tarjeta {
  titulo: string;
  valor: string;
  detalle: string;
}

const TITULOS = [
  'Egresados en directorio',
  'Empleabilidad',
  'Perfiles completos',
  'Participación en actividades',
  'Respuesta a encuestas',
  'Asistencia promedio',
];

@Component({
  selector: 'app-jefatura-inicio',
  standalone: true,
  template: `
    <h1 class="titulo">Panel de métricas de egresados</h1>
    <p class="subtitulo">
      Evidencia cuantitativa para el proceso de acreditación de ICCI
    </p>

    @if (error()) {
      <p class="card error" role="alert">{{ error() }}</p>
    }

    <section class="metricas">
      @for (m of metricas(); track m.titulo) {
        <article class="card">
          <p class="card__label">{{ m.titulo }}</p>
          <p class="card__valor">{{ m.valor }}</p>
          <p class="card__detalle">{{ m.detalle }}</p>
        </article>
      }
    </section>

    <article class="card aviso">
      Los gráficos de empleabilidad, rangos de sueldo y demografía se agregan en
      la siguiente etapa.
    </article>
  `,
  styles: [
    `
      .titulo {
        font-size: 1.6rem;
        font-weight: 800;
        color: var(--p-ink);
        margin: 0;
      }
      .subtitulo {
        font-size: 0.9rem;
        color: var(--p-muted);
        margin: 4px 0 22px;
      }
      .metricas {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 16px;
        margin-bottom: 16px;
      }
      .card {
        background: var(--p-surface);
        border: 1px solid var(--p-border);
        border-radius: 12px;
        padding: 20px;
      }
      .card__label {
        font-size: 0.85rem;
        color: var(--p-muted);
        margin: 0;
      }
      .card__valor {
        font-size: 2rem;
        font-weight: 800;
        color: var(--p-ink);
        margin: 6px 0 4px;
      }
      .card__detalle {
        font-size: 0.78rem;
        color: var(--p-muted);
        margin: 0;
      }
      .error {
        color: var(--p-danger);
        margin: 0 0 16px;
      }
      .aviso {
        font-size: 0.88rem;
        color: var(--p-muted);
      }
      @media (max-width: 900px) {
        .metricas {
          grid-template-columns: 1fr 1fr;
        }
      }
    `,
  ],
})
export class JefaturaInicioComponent {
  private readonly http = inject(HttpClient);

  readonly error = signal<string | null>(null);
  readonly metricas = signal<Tarjeta[]>(TITULOS.map((titulo) => ({ titulo, valor: '…', detalle: '' })));

  constructor() {
    this.http.get<Metricas>(`${API_URL}/egresados/metricas`).subscribe({
      next: (m) => this.metricas.set(this.armarTarjetas(m)),
      error: (err) => this.error.set(mensajeError(err, 'No se pudieron cargar las métricas.')),
    });
  }

  private armarTarjetas(m: Metricas): Tarjeta[] {
    const valores: [string, string][] = [
      [numero(m.total_egresados), `${numero(m.perfiles_completos)} con perfil completo`],
      [`${m.porcentaje_empleabilidad}%`, `de ${numero(m.con_situacion_laboral)} con situación laboral informada`],
      [`${m.porcentaje_perfiles_completos}%`, 'del directorio'],
      [`${m.porcentaje_participacion}%`, `${numero(m.participantes_actividades)} egresados asistieron a alguna`],
      [`${m.porcentaje_respuesta_encuestas}%`, `${numero(m.egresados_encuestados)} egresados respondieron`],
      [`${m.asistencia_promedio}%`, `en ${numero(m.informes_cierre)} informes de cierre`],
    ];
    return TITULOS.map((titulo, i) => ({ titulo, valor: valores[i][0], detalle: valores[i][1] }));
  }
}
