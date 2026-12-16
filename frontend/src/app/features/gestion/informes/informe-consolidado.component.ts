import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';

import { API_URL, mensajeError } from '../../../core/api';
import { descargarBlob, errorBlobAJson, nombreArchivo } from '../../../core/descargas';
import { EncuestaResumen, etiquetaTipo, fechaHora } from '../actividades/actividades.model';

interface FilaAsistencia {
  id_asistencia: number;
  id_egresado: number;
  asistio: boolean;
  egresado: { rut: string; nombres: string; apellido_paterno: string; apellido_materno: string | null; anio_egreso: number | null };
}

interface FilaInscripcion {
  id_egresado: number;
  egresado: FilaAsistencia['egresado'];
}

interface SesionInforme {
  id_sesion: number;
  titulo: string;
  fecha_inicio: string;
  fecha_termino: string | null;
  lugar: string | null;
  asistencias: FilaAsistencia[];
}

interface DetalleActividad {
  id_actividad: number;
  nombre: string;
  objetivo: string;
  descripcion: string | null;
  tipo: string;
  lugar: string | null;
  fecha_inicio: string;
  fecha_termino: string | null;
  cupo: number | null;
  inscripciones: FilaInscripcion[];
  sesiones: SesionInforme[];
  encuestas: EncuestaResumen[];
  informe_cierre: {
    id_informe: number;
    fecha_cierre: string | null;
    objetivo: string;
    flujo: string;
    resultados: string | null;
    observaciones: string | null;
    total_inscritos: number;
    total_asistentes: number;
    porcentaje_asistencia: string | number;
    fecha_actualizacion: string;
    archivos: { id_archivo: number; tipo: 'INFORME' | 'EVIDENCIA'; nombre_original: string; descripcion: string | null }[];
  } | null;
}

interface ResultadoEncuesta {
  id_encuesta: number;
  titulo: string;
  modalidad: 'PLATAFORMA' | 'FORMS';
  url_forms: string | null;
  total_respuestas: number;
  preguntas: {
    orden: number;
    enunciado: string;
    tipo: string;
    conteo?: { opcion: string; cantidad: number }[];
    promedio?: number;
    textos?: string[];
  }[];
}

/**
 * HU-10: informe de cierre consolidado. Junta automáticamente los datos de la actividad,
 * la asistencia y los resultados de sus encuestas; se imprime o se guarda como PDF.
 */
@Component({
  selector: 'app-informe-consolidado',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="no-imprimir barra-acciones">
      <p class="volver"><a routerLink="..">← Volver a la actividad</a></p>
      <button type="button" class="btn btn--primary" (click)="descargarPdf()" [disabled]="!a() || descargando()">
        {{ descargando() ? 'Generando PDF…' : 'Descargar PDF' }}
      </button>
    </div>

    @if (error()) {
      <div class="alert alert--error" role="alert">{{ error() }}</div>
    }

    @if (a(); as a) {
      <article class="card informe">
        <header class="informe__cabecera">
          <div class="informe__logos">
            <img src="escudo-uta.png" alt="Escudo de la Universidad de Tarapacá" class="informe__escudo" />
            <div class="informe__institucion">
              <p class="informe__universidad">Universidad de Tarapacá</p>
              <p>Departamento de Ingeniería en Computación e Informática</p>
            </div>
            <img src="logo-icci.png" alt="Ingeniería Civil en Computación e Informática" class="informe__icci" />
          </div>
          <h1 class="informe__titulo">Informe de cierre de actividad</h1>
          <p class="informe__actividad">{{ a.nombre }}</p>
          <p class="informe__fecha">
            Informe N.º {{ numero() }}<br />
            Arica, {{ fechaLarga(a.informe_cierre?.fecha_cierre) }}
          </p>
        </header>

        <section>
          <h2 class="card__title">1. Datos de la actividad</h2>
          <table class="tabla tabla--datos">
            <tbody>
              <tr><th>Tipo</th><td>{{ etiquetaTipo(a.tipo) }}</td></tr>
              <tr><th>Inicio</th><td>{{ fechaHora(a.fecha_inicio) }}</td></tr>
              <tr><th>Término</th><td>{{ fechaHora(a.fecha_termino) }}</td></tr>
              <tr><th>Lugar</th><td>{{ a.lugar ?? '—' }}</td></tr>
              <tr><th>Cupo</th><td>{{ a.cupo ?? 'Sin límite' }}</td></tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2 class="card__title">2. Objetivo</h2>
          <p class="texto">{{ a.informe_cierre?.objetivo ?? a.objetivo }}</p>
          @if (a.descripcion) { <p class="texto-suave">{{ a.descripcion }}</p> }
        </section>

        <section>
          <h2 class="card__title">3. Flujo de la actividad</h2>
          @if (a.informe_cierre) {
            <p class="texto texto--pre">{{ a.informe_cierre.flujo }}</p>
          } @else {
            <p class="texto-suave">Pendiente: complétalo en el formulario «Informe de cierre» de la actividad.</p>
          }
        </section>

        <section>
          <h2 class="card__title">4. Asistencia</h2>
          <p class="texto">Inscritos: {{ inscritos() }}. Asistentes: {{ totalAsistentes() }}. Porcentaje de asistencia: {{ porcentaje() }} %.</p>
          <table class="tabla">
            <thead><tr><th>#</th><th>RUT</th><th>Nombre</th><th>Egreso</th></tr></thead>
            <tbody>
              @for (r of asistentes(); track r.id_egresado; let i = $index) {
                <tr>
                  <td>{{ i + 1 }}</td>
                  <td>{{ r.egresado.rut }}</td>
                  <td>{{ nombre(r) }}</td>
                  <td>{{ r.egresado.anio_egreso ?? '—' }}</td>
                </tr>
              } @empty {
                <tr><td colspan="4" class="tabla__vacia">No hay asistentes registrados.</td></tr>
              }
            </tbody>
          </table>
          <h3 class="card__title">Desglose por sesión</h3>
          <div class="tabla-wrap">
            <table class="tabla">
              <thead><tr><th>Sesión</th><th>Horario</th><th>Lugar</th><th>Asistentes</th></tr></thead>
              <tbody>
                @for (sesion of a.sesiones; track sesion.id_sesion) {
                  <tr>
                    <td>{{ sesion.titulo }}</td>
                    <td>
                      {{ fechaHora(sesion.fecha_inicio) }}
                      @if (sesion.fecha_termino) { – {{ fechaHora(sesion.fecha_termino) }} }
                    </td>
                    <td>{{ sesion.lugar ?? '—' }}</td>
                    <td>
                      {{ asistentesEnSesion(sesion).length }} de {{ inscritos() }}
                      <div class="texto-suave">{{ nombresEnSesion(sesion) || 'Sin asistentes registrados' }}</div>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="tabla__vacia">La actividad no tiene sesiones.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 class="card__title">5. Resultados de encuestas</h2>
          @for (r of resultados(); track r.id_encuesta) {
            <div class="encuesta">
              <h3 class="encuesta__titulo">{{ r.titulo }}</h3>
              @if (r.modalidad === 'FORMS') {
                <p class="texto-suave">
                  <strong>Resultados externos:</strong> las respuestas de Google Forms no se importan al sistema y
                  deben revisarse directamente en el formulario.
                </p>
                @if (r.url_forms) {
                  <a [href]="r.url_forms" target="_blank" rel="noopener">Abrir formulario de Google Forms</a>
                }
              } @else {
                <p class="texto-suave"><strong>Encuesta interna (Plataforma)</strong></p>
                <p class="texto-suave">
                  {{ r.total_respuestas }} respuesta(s)
                  @if (asistentes().length) {
                    · {{ tasaRespuesta(r) }}% de {{ asistentes().length }} asistentes registrados
                  }
                </p>
                @for (p of r.preguntas; track p.orden) {
                  <div class="pregunta">
                    <p class="pregunta__enunciado">{{ p.orden }}. {{ p.enunciado }}</p>
                    @if (p.textos) {
                      <ul class="pregunta__textos">
                        @for (t of p.textos; track $index) { <li>{{ t }}</li> } @empty { <li>Sin respuestas.</li> }
                      </ul>
                    } @else {
                      <p class="texto">
                        @for (c of p.conteo; track c.opcion) {
                          {{ c.opcion }}: <strong>{{ c.cantidad }}</strong>{{ $last ? '' : ' · ' }}
                        }
                        @if (p.promedio !== undefined) { · Promedio <strong>{{ p.promedio }}</strong> }
                      </p>
                    }
                  </div>
                }
              }
            </div>
          } @empty {
            <p class="texto-suave">La actividad no tiene encuestas asociadas.</p>
          }
        </section>

        <section>
          <h2 class="card__title">6. Resultados y observaciones</h2>
          <p class="texto texto--pre"><strong>Resultados:</strong> {{ a.informe_cierre?.resultados || '—' }}</p>
          <p class="texto texto--pre"><strong>Observaciones:</strong> {{ a.informe_cierre?.observaciones || '—' }}</p>
        </section>

        @if (a.informe_cierre?.archivos?.length) {
          <section>
            <h2 class="card__title">7. Anexos</h2>
            <ul class="lista-simple">
              @for (f of a.informe_cierre!.archivos; track f.id_archivo) {
                <li>{{ f.tipo === 'INFORME' ? 'Informe' : 'Evidencia' }}: {{ f.nombre_original }}@if (f.descripcion) { ({{ f.descripcion }}) }</li>
              }
            </ul>
          </section>
        }
      </article>
    } @else if (!error()) {
      <p>Generando informe…</p>
    }
  `,
  styles: [
    `
      .barra-acciones { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
      .informe section { margin-top: 22px; }
      .informe section > .card__title { margin-bottom: 10px; }
      .encuesta__titulo { margin-top: 8px !important; }
      .informe { max-width: 900px; margin: 0 auto; padding: 32px 40px; }
      .informe__logos { display: flex; align-items: center; gap: 16px; padding-bottom: 12px; border-bottom: 1px solid var(--p-ink); }
      .informe__escudo { height: 64px; width: auto; }
      .informe__institucion { flex: 1; text-align: center; font-size: 0.8rem; color: var(--p-ink); }
      .informe__institucion p { margin: 0; }
      .informe__universidad { font-weight: 700; font-size: 0.95rem; text-transform: uppercase; }
      .informe__icci { height: 42px; width: auto; background: #fff; }
      .informe__titulo { margin: 22px 0 2px; text-align: center; font-size: 1.1rem; font-weight: 700; text-transform: uppercase; color: var(--p-ink); }
      .informe__actividad { margin: 0; text-align: center; color: var(--p-ink); }
      .informe__fecha { margin: 16px 0 0; text-align: right; font-size: 0.8rem; color: var(--p-ink); }
      .informe section > .card__title { text-transform: uppercase; font-size: 0.85rem; }
      @media (max-width: 640px) {
        .informe { padding: 20px 16px; }
        .informe__logos { flex-wrap: wrap; }
        .informe__icci { height: 36px; }
      }
      .tabla--datos th { width: 140px; text-align: left; }
      .texto--pre { white-space: pre-line; }
      .encuesta { margin-bottom: 16px; }
      .encuesta__titulo { font-size: 0.95rem; font-weight: 700; margin: 0 0 4px; color: var(--p-ink); }
      .pregunta { margin: 8px 0 0 8px; }
      .pregunta__enunciado { font-weight: 600; color: var(--p-ink); margin: 0 0 2px; }
      .pregunta__textos { margin: 4px 0 0; padding-left: 20px; font-size: 0.86rem; }
      @media print {
        .informe { border: none; padding: 0; }
        .metrica { border: 1px solid #ccc; }
        section { break-inside: avoid-page; }
      }
    `,
  ],
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../gestion.css'],
})
export class InformeConsolidadoComponent {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly etiquetaTipo = etiquetaTipo;
  readonly fechaHora = fechaHora;

  readonly a = signal<DetalleActividad | null>(null);
  readonly resultados = signal<ResultadoEncuesta[]>([]);
  readonly error = signal<string | null>(null);
  readonly descargando = signal(false);

  readonly asistentes = computed(() => {
    const actividad = this.a();
    if (!actividad) return [];
    const ids = new Set(
      actividad.sesiones.flatMap((sesion) =>
        sesion.asistencias.filter((r) => r.asistio).map((r) => r.id_egresado),
      ),
    );
    return actividad.inscripciones.filter((inscripcion) => ids.has(inscripcion.id_egresado));
  });
  readonly inscritos = computed(
    () => this.a()?.informe_cierre?.total_inscritos ?? this.a()?.inscripciones.length ?? 0,
  );
  readonly totalAsistentes = computed(
    () => this.a()?.informe_cierre?.total_asistentes ?? this.asistentes().length,
  );
  readonly porcentaje = computed(() => {
    const guardado = this.a()?.informe_cierre?.porcentaje_asistencia;
    if (guardado !== undefined && guardado !== null) return Number(guardado);
    return this.inscritos()
      ? Number(((this.asistentes().length / this.inscritos()) * 100).toFixed(2))
      : 0;
  });

  constructor() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.http.get<DetalleActividad>(`${API_URL}/actividades/${id}`).subscribe({
      next: (a) => {
        this.a.set(a);
        const pedidos = a.encuestas.map((e) =>
          this.http.get<ResultadoEncuesta>(`${API_URL}/encuestas/${e.id_encuesta}/resultados`),
        );
        (pedidos.length ? forkJoin(pedidos) : of([])).subscribe({
          next: (r) => this.resultados.set(r),
          error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar los resultados de las encuestas.')),
        });
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible generar el informe.')),
    });
  }

  nombre(r: { egresado: FilaAsistencia['egresado'] }): string {
    const e = r.egresado;
    return [e.nombres, e.apellido_paterno, e.apellido_materno].filter(Boolean).join(' ');
  }

  tasaRespuesta(r: ResultadoEncuesta): number {
    return Math.round((r.total_respuestas / this.asistentes().length) * 100);
  }

  asistentesEnSesion(sesion: SesionInforme): FilaAsistencia[] {
    return sesion.asistencias.filter((asistencia) => asistencia.asistio);
  }

  nombresEnSesion(sesion: SesionInforme): string {
    return this.asistentesEnSesion(sesion)
      .map((asistencia) => this.nombre(asistencia))
      .join(', ');
  }

  numero(): string {
    const a = this.a();
    if (!a) return '';
    const id = a.informe_cierre?.id_informe;
    return id ? `IC-${new Date(a.fecha_inicio).getFullYear()}-${String(id).padStart(3, '0')}` : '(sin guardar)';
  }

  fechaLarga(iso: string | null | undefined): string {
    return (iso ? new Date(iso) : new Date()).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  descargarPdf(): void {
    const a = this.a();
    if (!a) return;
    this.descargando.set(true);
    errorBlobAJson(this.http.get(`${API_URL}/actividades/${a.id_actividad}/informe/pdf`, { responseType: 'blob' })).subscribe({
      next: (pdf) => {
        this.descargando.set(false);
        descargarBlob(pdf, `informe-cierre-${nombreArchivo(a.nombre)}.pdf`);
      },
      error: (err) => {
        this.descargando.set(false);
        this.error.set(mensajeError(err, 'No fue posible generar el PDF.'));
      },
    });
  }
}
