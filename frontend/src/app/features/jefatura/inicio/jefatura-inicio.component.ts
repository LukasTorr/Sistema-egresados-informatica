import { DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  OnDestroy,
  signal,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ArcElement,
  BarElement,
  BarController,
  CategoryScale,
  Chart,
  type ChartConfiguration,
  type ChartOptions,
  type ChartType,
  DoughnutController,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';

import { API_URL, mensajeError } from '../../../core/api';
import { numero } from '../../../core/formato';
import { MetricasEgresados } from '../../../core/models/metricas.model';

Chart.register(ArcElement, BarController, BarElement, CategoryScale, DoughnutController, Legend, LinearScale, Tooltip);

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
  'Egresados con respuestas de encuesta',
  'Asistencia promedio',
];

@Component({
  selector: 'app-jefatura-inicio',
  standalone: true,
  imports: [DatePipe],
  template: `
    <header class="cabecera">
      <div>
        <h1 class="titulo">Panel de métricas de egresados</h1>
        <p class="subtitulo">
          Evidencia cuantitativa para el proceso de acreditación de ICCI
        </p>
      </div>
      <button class="boton-actualizar" type="button" (click)="cargarMetricas()" [disabled]="cargando()">
        {{ cargando() ? 'Actualizando…' : 'Actualizar métricas' }}
      </button>
    </header>

    @if (error()) {
      <p class="card error" role="alert">{{ error() }}</p>
    }

    <section class="filtros-cohorte card" aria-label="Filtro por cohorte de egreso">
      <div class="campo-anio">
        <label for="anio-egreso-desde">Año de egreso desde</label>
        <input id="anio-egreso-desde" type="number" min="1900" max="2200"
          [value]="anioDesde()" (input)="actualizarAnioDesde($event)" />
      </div>
      <div class="campo-anio">
        <label for="anio-egreso-hasta">Año de egreso hasta</label>
        <input id="anio-egreso-hasta" type="number" min="1900" max="2200"
          [value]="anioHasta()" (input)="actualizarAnioHasta($event)" />
      </div>
      <div class="acciones-filtro">
        <button class="boton-secundario" type="button" (click)="exportarCsv()" [disabled]="!datos() || cargando()">
          Exportar evidencia CSV
        </button>
      </div>
      @if (errorFiltro()) {
        <p class="error-filtro" role="alert">{{ errorFiltro() }}</p>
      }
      <p class="ayuda-filtro">
        El panel se actualiza automáticamente al escribir. Borra ambos campos para mostrar todas las cohortes,
        incluidos los egresados sin año registrado; al filtrar, estos últimos se excluyen.
      </p>
      <p class="estado-filtro" aria-live="polite">
        @if (cargando()) {
          Actualizando las métricas del panel…
        } @else {
          @if (filtroAplicado().desde !== null || filtroAplicado().hasta !== null) {
            Panel filtrado por año de egreso:
            {{ filtroAplicado().desde ?? 'sin límite inferior' }}–{{ filtroAplicado().hasta ?? 'sin límite superior' }}.
          } @else {
            Panel mostrando todas las cohortes.
          }
          Tarjetas, tablas y gráficos usan este filtro; el promedio de asistencia de informes sigue siendo global.
        }
      </p>
    </section>

    <section class="metricas">
      @for (m of metricas(); track m.titulo) {
        <article class="card">
          <p class="card__label">{{ m.titulo }}</p>
          <p class="card__valor">{{ m.valor }}</p>
          <p class="card__detalle">{{ m.detalle }}</p>
        </article>
      }
    </section>

    @if (datos(); as d) {
      <section class="desgloses">
        <h2 class="seccion__titulo">Cobertura y actualización de perfiles</h2>
        <article class="card cobertura">
          <p class="card__detalle">
            Contacto registrado no confirma que el dato siga vigente. La actualización corresponde a cualquier cambio
            general del perfil durante los últimos 12 meses.
          </p>
          <div class="cobertura__grid">
            <div><span>Con correo</span><strong>{{ numero(d.contactabilidad.con_correo) }}
              ({{ d.contactabilidad.porcentaje_con_correo }}%)</strong></div>
            <div><span>Con teléfono</span><strong>{{ numero(d.contactabilidad.con_telefono) }}
              ({{ d.contactabilidad.porcentaje_con_telefono }}%)</strong></div>
            <div><span>Con algún contacto</span><strong>{{ numero(d.contactabilidad.con_dato_contacto) }}
              ({{ d.contactabilidad.porcentaje_con_dato_contacto }}%)</strong></div>
            <div><span>Perfil modificado en 12 meses</span><strong>
              {{ numero(d.contactabilidad.perfiles_actualizados_12_meses) }}
              ({{ d.contactabilidad.porcentaje_actualizados_12_meses }}%)</strong></div>
          </div>
        </article>

        <h2 class="seccion__titulo">Demografía</h2>
        <div class="desgloses__grid">
          <article class="card desglose">
            <h3 class="card__label">Por especialidad</h3>
            <div class="chart-wrap">
              <canvas #especialidadChart role="img" aria-label="Gráfico de egresados por especialidad"
                [style.height.px]="alturaGrafico(d.demografia.por_especialidad.length)"></canvas>
            </div>
            <table class="distribucion">
              <tbody>
                @for (fila of d.demografia.por_especialidad; track fila.especialidad) {
                  <tr><th>{{ fila.especialidad }}</th><td>{{ numero(fila.cantidad) }}</td></tr>
                } @empty {
                  <tr><td colspan="2">Sin datos</td></tr>
                }
              </tbody>
            </table>
          </article>

          <article class="card desglose">
            <h3 class="card__label">Por año de egreso</h3>
            <div class="chart-wrap">
              <canvas #anioChart role="img" aria-label="Gráfico de egresados por año de egreso"
                [style.height.px]="alturaGrafico(d.demografia.por_anio_egreso.length)"></canvas>
            </div>
            <table class="distribucion">
              <tbody>
                @for (fila of d.demografia.por_anio_egreso; track fila.etiqueta) {
                  <tr><th>{{ fila.etiqueta }}</th><td>{{ numero(fila.cantidad) }}</td></tr>
                } @empty {
                  <tr><td colspan="2">Sin datos</td></tr>
                }
              </tbody>
            </table>
          </article>

          <article class="card desglose">
            <h3 class="card__label">Por ciudad de residencia</h3>
            <div class="chart-wrap chart-wrap--scroll">
              <canvas #ciudadChart role="img" aria-label="Gráfico de egresados por ciudad de residencia"
                [style.height.px]="alturaGrafico(d.demografia.por_ciudad.length)"></canvas>
            </div>
            <table class="distribucion">
              <tbody>
                @for (fila of d.demografia.por_ciudad; track fila.ciudad) {
                  <tr><th>{{ fila.ciudad }}</th><td>{{ numero(fila.cantidad) }}</td></tr>
                } @empty {
                  <tr><td colspan="2">Sin datos</td></tr>
                }
              </tbody>
            </table>
          </article>
        </div>

        <h2 class="seccion__titulo">Empleabilidad y sueldos</h2>
        <div class="desgloses__grid">
          <article class="card desglose">
            <h3 class="card__label">Situación laboral actual</h3>
            <p class="card__detalle">Porcentaje sobre {{ numero(d.empleabilidad.total_egresados) }} egresados.</p>
            <div class="chart-wrap chart-wrap--circular">
              <canvas #empleabilidadChart role="img" aria-label="Gráfico de situación laboral actual"></canvas>
            </div>
            <table class="distribucion">
              <thead><tr><th>Estado</th><th>Cantidad</th><th>Porcentaje</th></tr></thead>
              <tbody>
                @for (fila of d.empleabilidad.por_estado_actual; track fila.etiqueta) {
                  <tr>
                    <th>{{ fila.etiqueta }}</th>
                    <td>{{ numero(fila.cantidad) }}</td>
                    <td>{{ fila.porcentaje }}%</td>
                  </tr>
                }
              </tbody>
            </table>
          </article>

          <article class="card desglose">
            <h3 class="card__label">Rango de sueldo</h3>
            <p class="card__detalle">
              Base: {{ numero(d.sueldos.total_con_situacion_actual) }} con situación actual.
              Con dato: {{ numero(d.sueldos.con_dato) }} ({{ d.sueldos.porcentaje_con_dato }}%);
              sin dato: {{ numero(d.sueldos.sin_dato) }} ({{ d.sueldos.porcentaje_sin_dato }}%).
            </p>
            <div class="salarios__graficos">
              <div>
                <p class="card__detalle">Distribución por rango</p>
                <div class="chart-wrap">
                  <canvas #rangoSueldoChart role="img" aria-label="Gráfico de distribución por rango de sueldo"></canvas>
                </div>
              </div>
              <div>
                <p class="card__detalle">Cobertura del dato salarial</p>
                <div class="chart-wrap chart-wrap--circular">
                  <canvas #datoSueldoChart role="img" aria-label="Gráfico de egresados con y sin dato salarial"></canvas>
                </div>
              </div>
            </div>
            <table class="distribucion">
              <thead><tr><th>Rango</th><th>Cantidad</th><th>Porcentaje</th></tr></thead>
              <tbody>
                @for (fila of d.sueldos.distribucion_por_rango; track fila.rango_sueldo) {
                  <tr>
                    <th>{{ fila.etiqueta }}</th>
                    <td>{{ numero(fila.cantidad) }}</td>
                    <td>{{ fila.porcentaje }}%</td>
                  </tr>
                }
              </tbody>
            </table>
          </article>
        </div>

        <h2 class="seccion__titulo">Participación en actividades recientes</h2>
        <article class="card desglose">
          <div class="chart-wrap chart-wrap--participacion">
            <canvas #participacionChart role="img"
              aria-label="Gráfico comparativo de inscritos, asistentes y respuestas de encuestas internas por actividad"></canvas>
          </div>
          <div class="tabla-wrap">
            <table class="distribucion">
              <thead>
                <tr><th>Actividad</th><th>Fecha</th><th>Inscritos</th><th>Asistentes</th><th>Respuestas internas</th></tr>
              </thead>
              <tbody>
                @for (actividad of d.participacion.actividades_recientes; track actividad.id_actividad) {
                  <tr>
                    <th>{{ actividad.nombre }}</th>
                    <td>{{ actividad.fecha_inicio | date:'mediumDate' }}</td>
                    <td>{{ numero(actividad.total_inscritos) }}</td>
                    <td>{{ numero(actividad.total_asistentes) }}</td>
                    <td>{{ numero(actividad.respuestas_encuestas_internas) }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="5">No hay actividades iniciadas.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </article>
      </section>
    }

    <p class="nota">
      El filtro de cohorte aplica a demografía, empleo, sueldos, contacto y participación. El promedio de asistencia
      de informes de cierre permanece global porque los informes no guardan desglose por cohorte. Esta exportación
      es evidencia complementaria, no reemplaza las fichas ni el análisis oficial solicitado por CNA.
    </p>
  `,
  styles: [
    `
      .cabecera {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
      }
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
      .boton-actualizar {
        border: 0;
        border-radius: 8px;
        padding: 10px 14px;
        background: var(--p-primary);
        color: white;
        font: inherit;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
      .boton-actualizar:disabled { opacity: 0.65; cursor: wait; }
      .boton-secundario {
        border: 1px solid var(--p-border-strong); border-radius: 8px; padding: 9px 13px;
        background: var(--p-surface); color: var(--p-ink); font: inherit; font-weight: 700; cursor: pointer;
      }
      .boton-secundario:disabled { opacity: 0.55; cursor: not-allowed; }
      .filtros-cohorte {
        display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin-bottom: 16px;
      }
      .campo-anio { display: grid; gap: 5px; }
      .campo-anio label { color: var(--p-muted); font-size: 0.8rem; }
      .campo-anio input {
        width: 150px; border: 1px solid var(--p-border-strong); border-radius: 7px;
        padding: 8px; color: var(--p-ink); background: var(--p-surface); font: inherit;
      }
      .acciones-filtro { display: flex; gap: 8px; flex-wrap: wrap; }
      .ayuda-filtro { flex-basis: 100%; margin: 0; color: var(--p-muted); font-size: 0.78rem; }
      .estado-filtro { flex-basis: 100%; margin: 0; color: var(--p-ink); font-size: 0.82rem; font-weight: 600; }
      .error-filtro { flex-basis: 100%; margin: 0; color: var(--p-danger); font-size: 0.84rem; }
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
      .nota {
        font-size: 0.88rem;
        color: var(--p-muted);
        margin: 8px 0 0;
      }
      .desgloses { display: grid; gap: 12px; margin: 20px 0; }
      .seccion__titulo { font-size: 1.1rem; color: var(--p-ink); margin-top: 8px; }
      .cobertura__grid {
        display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 14px;
      }
      .cobertura__grid div { display: grid; gap: 5px; padding: 12px; background: var(--p-bg); border-radius: 8px; }
      .cobertura__grid span { color: var(--p-muted); font-size: 0.78rem; }
      .cobertura__grid strong { color: var(--p-ink); font-size: 1rem; }
      .desgloses__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
      .desglose { min-width: 0; overflow-x: auto; }
      .chart-wrap { position: relative; height: 260px; margin: 14px 0; }
      .chart-wrap--scroll { max-height: 360px; overflow-y: auto; }
      .chart-wrap--circular { max-width: 360px; margin-inline: auto; }
      .chart-wrap--participacion { height: 340px; }
      .chart-wrap canvas { display: block; max-width: 100%; }
      .salarios__graficos { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
      .distribucion { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 0.82rem; }
      .distribucion th, .distribucion td { padding: 8px; border-bottom: 1px solid var(--p-border); text-align: left; }
      .distribucion td:not(:first-child) { text-align: right; white-space: nowrap; }
      @media (max-width: 900px) {
        .cabecera { flex-direction: column; }
        .metricas {
          grid-template-columns: 1fr 1fr;
        }
        .desgloses__grid { grid-template-columns: 1fr; }
        .salarios__graficos { grid-template-columns: 1fr; }
        .cobertura__grid { grid-template-columns: 1fr 1fr; }
      }
      @media (max-width: 520px) { .cobertura__grid { grid-template-columns: 1fr; } }
    `,
  ],
})
export class JefaturaInicioComponent implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private graficos: Array<{ destroy(): void }> = [];
  private temporizadorFiltro: number | null = null;
  private filtroPendiente: { desde: number | null; hasta: number | null } | null = null;

  @ViewChild('especialidadChart') private especialidadCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('anioChart') private anioCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('ciudadChart') private ciudadCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('empleabilidadChart') private empleabilidadCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('rangoSueldoChart') private rangoSueldoCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('datoSueldoChart') private datoSueldoCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('participacionChart') private participacionCanvas?: ElementRef<HTMLCanvasElement>;

  readonly error = signal<string | null>(null);
  readonly datos = signal<MetricasEgresados | null>(null);
  readonly metricas = signal<Tarjeta[]>(TITULOS.map((titulo) => ({ titulo, valor: '…', detalle: '' })));
  readonly cargando = signal(false);
  readonly anioDesde = signal('');
  readonly anioHasta = signal('');
  readonly errorFiltro = signal<string | null>(null);
  readonly filtroAplicado = signal<{ desde: number | null; hasta: number | null }>({ desde: null, hasta: null });
  readonly numero = numero;

  constructor() {
    this.cargarMetricas();
  }

  ngOnDestroy(): void {
    if (this.temporizadorFiltro !== null) window.clearTimeout(this.temporizadorFiltro);
    this.destruirGraficos();
  }

  alturaGrafico(categorias: number): number {
    return Math.max(240, categorias * 32);
  }

  actualizarAnioDesde(evento: Event): void {
    if (evento.target instanceof HTMLInputElement) {
      this.anioDesde.set(evento.target.value);
      this.programarAplicacionFiltro();
    }
  }

  actualizarAnioHasta(evento: Event): void {
    if (evento.target instanceof HTMLInputElement) {
      this.anioHasta.set(evento.target.value);
      this.programarAplicacionFiltro();
    }
  }

  private programarAplicacionFiltro(): void {
    if (this.temporizadorFiltro !== null) window.clearTimeout(this.temporizadorFiltro);
    this.temporizadorFiltro = window.setTimeout(() => {
      this.temporizadorFiltro = null;
      const filtro = this.leerFiltroCohorte();
      if (!filtro) {
        this.filtroPendiente = null;
        return;
      }
      this.errorFiltro.set(null);
      this.cargarMetricas(filtro);
    }, 450);
  }

  private leerFiltroCohorte(): { desde: number | null; hasta: number | null } | null {
    const textoDesde = this.anioDesde().trim();
    const textoHasta = this.anioHasta().trim();
    const desde = textoDesde ? Number(textoDesde) : null;
    const hasta = textoHasta ? Number(textoHasta) : null;
    if (
      (desde !== null && (!/^\d{4}$/.test(textoDesde) || desde < 1900 || desde > 2200)) ||
      (hasta !== null && (!/^\d{4}$/.test(textoHasta) || hasta < 1900 || hasta > 2200))
    ) {
      this.errorFiltro.set('Ingresa el año completo, entre 1900 y 2200.');
      return null;
    }
    if (desde !== null && hasta !== null && desde > hasta) {
      this.errorFiltro.set('El año inicial no puede ser mayor que el año final.');
      return null;
    }
    return { desde, hasta };
  }

  cargarMetricas(filtro = this.filtroAplicado()): void {
    if (this.cargando()) {
      this.filtroPendiente = filtro;
      return;
    }

    this.cargando.set(true);
    this.error.set(null);
    let params = new HttpParams();
    if (filtro.desde !== null) params = params.set('anio_egreso_desde', filtro.desde);
    if (filtro.hasta !== null) params = params.set('anio_egreso_hasta', filtro.hasta);
    this.http
      .get<MetricasEgresados>(`${API_URL}/egresados/metricas`, { params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (m) => {
          this.filtroAplicado.set(filtro);
          this.datos.set(m);
          this.metricas.set(this.armarTarjetas(m));
          afterNextRender(
            () => {
              if (this.datos() === m) this.actualizarGraficos(m);
            },
            { injector: this.injector },
          );
          this.cargando.set(false);
          this.cargarFiltroPendiente();
        },
        error: (err) => {
          this.error.set(mensajeError(err, 'No se pudieron cargar las métricas.'));
          this.cargando.set(false);
          this.cargarFiltroPendiente();
        },
      });
  }

  private cargarFiltroPendiente(): void {
    const filtro = this.filtroPendiente;
    if (!filtro) return;
    this.filtroPendiente = null;
    this.cargarMetricas(filtro);
  }

  exportarCsv(): void {
    const m = this.datos();
    if (!m) return;

    const filtro = this.filtroAplicado();
    const filas: (string | number)[][] = [
      ['Sección', 'Indicador', 'Cantidad', 'Porcentaje'],
      ['Filtro', 'Año de egreso desde', filtro.desde ?? 'Sin límite'],
      ['Filtro', 'Año de egreso hasta', filtro.hasta ?? 'Sin límite'],
      ['Resumen', 'Total egresados', m.total_egresados, 100],
      ['Resumen', 'Perfiles completos', m.perfiles_completos, m.porcentaje_perfiles_completos],
      ['Resumen', 'Empleabilidad reportada', m.con_situacion_laboral, m.porcentaje_empleabilidad],
      ['Resumen', 'Asistieron a alguna actividad', m.participantes_actividades, m.porcentaje_participacion],
      ['Resumen', 'Respondieron encuestas', m.egresados_encuestados, m.porcentaje_respuesta_encuestas],
      ['Contacto', 'Con correo registrado', m.contactabilidad.con_correo, m.contactabilidad.porcentaje_con_correo],
      ['Contacto', 'Con teléfono registrado', m.contactabilidad.con_telefono, m.contactabilidad.porcentaje_con_telefono],
      ['Contacto', 'Con algún contacto registrado', m.contactabilidad.con_dato_contacto, m.contactabilidad.porcentaje_con_dato_contacto],
      [
        'Contacto',
        'Perfil modificado en últimos 12 meses',
        m.contactabilidad.perfiles_actualizados_12_meses,
        m.contactabilidad.porcentaje_actualizados_12_meses,
      ],
      ...m.demografia.por_anio_egreso.map((item) => ['Cohorte', item.etiqueta, item.cantidad, '']),
      ...m.demografia.por_especialidad.map((item) => ['Demografía', item.especialidad, item.cantidad, '']),
      ...m.demografia.por_ciudad.map((item) => ['Demografía', item.ciudad, item.cantidad, '']),
      ...m.empleabilidad.por_estado_actual.map((item) => ['Empleo', item.etiqueta, item.cantidad, item.porcentaje]),
      ...m.sueldos.distribucion_por_rango.map((item) => ['Sueldo', item.etiqueta, item.cantidad, item.porcentaje]),
      ...m.participacion.actividades_recientes.map((item) => [
        'Actividad',
        item.nombre,
        item.total_inscritos,
        `Asistentes: ${item.total_asistentes}; respuestas PLATAFORMA: ${item.respuestas_encuestas_internas}`,
      ]),
      ['Global', 'Informes de cierre', m.informes_cierre, ''],
      ['Global', 'Asistencia promedio en informes de cierre', m.asistencia_promedio, '%'],
    ];
    const csv = `\uFEFF${filas.map((fila) => fila.map((celda) => this.celdaCsv(celda)).join(';')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `egresados-acreditacion-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  private celdaCsv(valor: string | number): string {
    let texto = String(valor);
    if (/^[\s]*[=+\-@]/.test(texto)) texto = `'${texto}`;
    return `"${texto.replace(/"/g, '""')}"`;
  }

  private actualizarGraficos(m: MetricasEgresados): void {
    this.destruirGraficos();
    const especialidad = m.demografia.por_especialidad;
    const anio = m.demografia.por_anio_egreso;
    const ciudad = m.demografia.por_ciudad;
    const estados = m.empleabilidad.por_estado_actual;
    const rangos = m.sueldos.distribucion_por_rango;
    const actividades = m.participacion.actividades_recientes;

    this.agregarGrafico(this.canvas(this.especialidadCanvas, 'especialidad'), {
      type: 'bar',
      data: {
        labels: especialidad.map((fila) => fila.especialidad),
        datasets: [{ label: 'Egresados', data: especialidad.map((fila) => fila.cantidad), backgroundColor: '#3978c5' }],
      },
      options: this.opcionesBarras(true),
    });
    this.agregarGrafico(this.canvas(this.anioCanvas, 'año de egreso'), {
      type: 'bar',
      data: {
        labels: anio.map((fila) => fila.etiqueta),
        datasets: [{ label: 'Egresados', data: anio.map((fila) => fila.cantidad), backgroundColor: '#4e9a76' }],
      },
      options: this.opcionesBarras(),
    });
    this.agregarGrafico(this.canvas(this.ciudadCanvas, 'ciudad'), {
      type: 'bar',
      data: {
        labels: ciudad.map((fila) => fila.ciudad),
        datasets: [{
          label: 'Egresados',
          data: ciudad.map((fila) => fila.cantidad),
          backgroundColor: ciudad.map((_, i) => this.color(i)),
        }],
      },
      options: this.opcionesBarras(true),
    });
    this.agregarGrafico(this.canvas(this.empleabilidadCanvas, 'situación laboral'), {
      type: 'doughnut',
      data: {
        labels: estados.map((fila) => fila.etiqueta),
        datasets: [{
          data: estados.map((fila) => fila.cantidad),
          backgroundColor: estados.map((_, i) => this.color(i)),
        }],
      },
      options: this.opcionesCircular(),
    });
    this.agregarGrafico(this.canvas(this.rangoSueldoCanvas, 'rango de sueldo'), {
      type: 'bar',
      data: {
        labels: rangos.map((fila) => fila.etiqueta),
        datasets: [{
          label: 'Egresados',
          data: rangos.map((fila) => fila.cantidad),
          backgroundColor: rangos.map((fila) => fila.rango_sueldo === 'NO_INFORMA' ? '#9aa3af' : '#d09a42'),
        }],
      },
      options: this.opcionesBarras(true),
    });
    this.agregarGrafico(this.canvas(this.datoSueldoCanvas, 'cobertura del dato salarial'), {
      type: 'doughnut',
      data: {
        labels: ['Con dato', 'Sin dato'],
        datasets: [{
          data: [m.sueldos.con_dato, m.sueldos.sin_dato],
          backgroundColor: ['#4e9a76', '#9aa3af'],
        }],
      },
      options: this.opcionesCircular(),
    });
    this.agregarGrafico(this.canvas(this.participacionCanvas, 'participación'), {
      type: 'bar',
      data: {
        labels: actividades.map((actividad) => actividad.nombre),
        datasets: [
          {
            label: 'Inscritos',
            data: actividades.map((actividad) => actividad.total_inscritos),
            backgroundColor: '#3978c5',
          },
          {
            label: 'Asistentes',
            data: actividades.map((actividad) => actividad.total_asistentes),
            backgroundColor: '#4e9a76',
          },
          {
            label: 'Respuestas internas',
            data: actividades.map((actividad) => actividad.respuestas_encuestas_internas),
            backgroundColor: '#d09a42',
          },
        ],
      },
      options: { ...this.opcionesBarras(true), plugins: { legend: { position: 'bottom' } } },
    });
  }

  private agregarGrafico<TType extends ChartType>(
    canvas: HTMLCanvasElement,
    config: ChartConfiguration<TType>,
  ): void {
    this.graficos.push(new Chart(canvas, config));
  }

  private canvas(
    referencia: ElementRef<HTMLCanvasElement> | undefined,
    nombre: string,
  ): HTMLCanvasElement {
    if (!referencia) throw new Error(`No se encontró el canvas del gráfico de ${nombre}.`);
    return referencia.nativeElement;
  }

  private opcionesBarras(horizontal = false): ChartOptions<'bar'> {
    return {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: horizontal ? 'y' : 'x',
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, ticks: { precision: 0 } },
        y: { beginAtZero: true, ticks: { precision: 0 } },
      },
    };
  }

  private opcionesCircular(): ChartOptions<'doughnut'> {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } },
    };
  }

  private color(indice: number): string {
    const colores = ['#3978c5', '#4e9a76', '#d09a42', '#8a6bb8', '#d16f67', '#5a9fa3', '#87944b'];
    return colores[indice % colores.length];
  }

  private destruirGraficos(): void {
    for (const grafico of this.graficos) grafico.destroy();
    this.graficos = [];
  }

  private armarTarjetas(m: MetricasEgresados): Tarjeta[] {
    const valores: [string, string][] = [
      [numero(m.total_egresados), `${numero(m.perfiles_completos)} con perfil completo`],
      [
        `${m.porcentaje_empleabilidad}%`,
        `de ${numero(m.con_situacion_laboral)} con situación laboral actual informada en la cohorte`,
      ],
      [`${m.porcentaje_perfiles_completos}%`, 'del directorio'],
      [
        `${m.porcentaje_participacion}%`,
        `${numero(m.participantes_actividades)} egresados de la cohorte asistieron a alguna actividad`,
      ],
      [
        `${m.porcentaje_respuesta_encuestas}%`,
        `${numero(m.egresados_encuestados)} egresados de la cohorte respondieron alguna encuesta; no es tasa por invitación`,
      ],
      [`${m.asistencia_promedio}%`, `promedio global en ${numero(m.informes_cierre)} informes; no filtrado por cohorte`],
    ];
    return TITULOS.map((titulo, i) => ({ titulo, valor: valores[i][0], detalle: valores[i][1] }));
  }
}
