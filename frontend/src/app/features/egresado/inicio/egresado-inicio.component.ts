import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';

import { RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { Actividad, fechaHora } from '../../gestion/actividades/actividades.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificacionesService, TipoDestinoNotificacion } from '../../../core/services/notificaciones.service';
import { Oferta, PaginaOfertas, etiquetaTipoOferta, fechaPlazo } from '../../gestion/ofertas/ofertas.model';

interface EncuestaInicio {
  id_encuesta: number;
  titulo: string;
  descripcion: string | null;
  modalidad: 'PLATAFORMA' | 'FORMS';
  url_forms: string | null;
  respondida: boolean;
  disponible_para_responder: boolean;
  actividad: { id_actividad: number; nombre: string } | null;
  _count: { preguntas: number };
}

interface PerfilActualizacion {
  ultima_actualizacion_situacion_laboral: string | null;
}

interface ComunicacionInicio {
  id: number;
  titulo: string;
  meta: string;
  texto: string;
  tipo_destino: TipoDestinoNotificacion;
  id_destino: number | null;
}

interface ComunicacionApiInicio {
  id_comunicacion: number;
  titulo: string;
  contenido: string;
  fecha_publicacion: string;
  tipo_destino: TipoDestinoNotificacion;
  id_destino: number | null;
  funcionario: { nombres: string; apellido_paterno: string } | null;
}

function mesesCompletosDesde(fechaIso: string): number | null {
  const fecha = new Date(fechaIso);
  if (Number.isNaN(fecha.getTime())) return null;

  const ahora = new Date();
  let meses = (ahora.getFullYear() - fecha.getFullYear()) * 12 + ahora.getMonth() - fecha.getMonth();
  const ultimoDiaMesAniversario = new Date(fecha.getFullYear(), fecha.getMonth() + meses + 1, 0).getDate();
  const aniversario = new Date(
    fecha.getFullYear(),
    fecha.getMonth() + meses,
    Math.min(fecha.getDate(), ultimoDiaMesAniversario),
    fecha.getHours(),
    fecha.getMinutes(),
    fecha.getSeconds(),
    fecha.getMilliseconds(),
  );
  if (ahora < aniversario) meses--;
  return Math.max(meses, 0);
}

@Component({
  selector: 'app-egresado-inicio',
  standalone: true,
  imports: [RouterLink],
  template: `
    <h1 class="titulo">Hola, {{ auth.usuarioActual()?.nombres }}</h1>
    <p class="subtitulo">
      Novedades del Departamento de Ingeniería en Computación e Informática
    </p>

    @if (mostrarAvisoSituacion()) {
      <div class="banner">
        <div>
          <p class="banner__titulo">
            Tu situación laboral no se actualiza hace {{ mesesDesdeSituacion() }}
            {{ mesesDesdeSituacion() === 1 ? 'mes' : 'meses' }}.
          </p>
        <p class="banner__texto">
          Mantener tu perfil al día ayuda a la carrera en su proceso de
          acreditación y te permite recibir ofertas pertinentes.
        </p>
        </div>
        <a routerLink="/egresado/perfil" class="boton">Actualizar perfil</a>
      </div>
    }

    @if (errorActualizacionSituacion()) {
      <div class="alert alert--error" role="alert">{{ errorActualizacionSituacion() }}</div>
    }

    <section class="card encuestas">
      <div class="card__fila">
        <div>
          <h2 class="card__titulo">Encuestas pendientes y disponibles</h2>
          <p class="card__descripcion">Responde encuestas internas o abre el formulario externo.</p>
        </div>
        <a routerLink="/egresado/encuestas" class="enlace">Ver todas →</a>
      </div>
      @if (errorEncuestas()) {
        <div class="alert alert--error" role="alert">{{ errorEncuestas() }}</div>
      }
      <ul class="lista">
        @for (e of encuestasPendientes(); track e.id_encuesta) {
          <li class="item">
            <p class="item__titulo">{{ e.titulo }}</p>
            <p class="item__meta">
              @if (e.actividad) { {{ e.actividad.nombre }} · }
              @if (e.modalidad === 'FORMS') { Google Forms }
              @else { Plataforma · {{ e._count.preguntas }} pregunta(s) }
            </p>
            @if (e.descripcion) { <p class="item__texto">{{ e.descripcion }}</p> }
            @if (e.modalidad === 'FORMS' && e.url_forms) {
              <a class="boton boton--secundario" [href]="e.url_forms" target="_blank" rel="noopener">
                Abrir Google Forms
              </a>
              <p class="item__meta">Las respuestas se registran en Google Forms, no en esta plataforma.</p>
            } @else if (e.modalidad === 'FORMS') {
              <p class="item__meta">El formulario externo no tiene un enlace disponible.</p>
            } @else if (!e.disponible_para_responder) {
              <p class="item__meta" role="status">Disponible para responder al finalizar la actividad.</p>
            } @else {
              <a class="boton" [routerLink]="['/egresado/encuestas', e.id_encuesta]">Responder</a>
            }
          </li>
        } @empty {
          <li class="item">
            <p class="item__texto">
              {{ cargandoEncuestas() ? 'Cargando encuestas…' : 'No tienes encuestas pendientes por ahora.' }}
            </p>
          </li>
        }
      </ul>
    </section>

    @for (a of encuentros(); track a.id_actividad) {
      <article class="card encuentro">
        <p class="encuentro__etiqueta">Encuentro anual de egresados</p>
        <h2 class="card__titulo">{{ a.nombre }}</h2>
        <p class="item__meta">{{ fechaHora(a.fecha_inicio) }}@if (a.lugar) { · {{ a.lugar }} }</p>
        <p class="item__texto">{{ a.objetivo }}</p>
        <div class="encuentro__acciones">
          <a routerLink="/egresado/actividades" class="boton">{{ a.inscrito ? 'Ya estás inscrito/a' : 'Inscribirme' }}</a>
          @for (e of a.encuestas; track e.id_encuesta) {
            @if (e.modalidad === 'FORMS' && e.url_forms) {
              <a [href]="e.url_forms" target="_blank" rel="noopener" class="boton boton--secundario">{{ e.titulo }}</a>
            } @else {
              <a [routerLink]="['/egresado/encuestas', e.id_encuesta]" class="boton boton--secundario">{{ e.titulo }}</a>
            }
          }
        </div>
      </article>
    }

    @if (ofertas().length) {
      <article class="card ofertas">
        <div class="card__fila">
          <h2 class="card__titulo">Ofertas laborales recientes</h2>
          <a routerLink="/egresado/ofertas" class="enlace">Ver todas →</a>
        </div>
        <ul class="lista">
          @for (o of ofertas(); track o.id_oferta) {
            <li class="item item--clicable">
              <a class="item__accion" [routerLink]="['/egresado/notificaciones/oferta', o.id_oferta]">
                <span class="item__titulo">{{ o.titulo }}</span>
                <span class="item__meta">{{ etiquetaTipoOferta(o.tipo) }} · {{ o.empresa }} · postula hasta el {{ fechaPlazo(o.fecha_cierre) }}</span>
                <span class="item__abrir">Abrir detalle →</span>
              </a>
            </li>
          }
        </ul>
      </article>
    }

    <article class="card">
      <h2 class="card__titulo">Comunicaciones del departamento</h2>
      <p class="card__descripcion">
        Avisos publicados. La campanita reúne los avisos recientes y señala cuáles aún no has revisado.
      </p>
      @if (notificaciones.error()) {
        <div class="alert alert--error" role="alert">{{ notificaciones.error() }}</div>
      }
      <ul class="lista">
        @for (c of comunicaciones(); track c.id) {
          <li class="item item--clicable">
            <button type="button" class="item__accion" (click)="abrirComunicacion(c)">
              <span class="item__titulo">{{ c.titulo }}</span>
              <span class="item__meta">{{ c.meta }}</span>
              <span class="item__texto">{{ c.texto }}</span>
              <span class="item__abrir">Abrir aviso o destino →</span>
            </button>
          </li>
        } @empty {
          <li class="item"><p class="item__texto">No tienes comunicaciones por ahora.</p></li>
        }
      </ul>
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
      .banner {
        background: var(--p-warn-bg);
        border-radius: 12px;
        padding: 18px 22px;
        margin-bottom: 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
      }
      .banner__titulo {
        font-weight: 700;
        color: var(--p-warn);
        margin: 0 0 4px;
      }
      .banner__texto {
        font-size: 0.88rem;
        color: var(--p-muted);
        margin: 0;
      }
      .card {
        background: var(--p-surface);
        border: 1px solid var(--p-border);
        border-radius: 12px;
        padding: 22px;
      }
      .card__titulo {
        font-size: 1.05rem;
        font-weight: 700;
        color: var(--p-ink);
        margin: 0 0 14px;
      }
      .card__descripcion {
        font-size: 0.84rem;
        color: var(--p-muted);
        margin: -6px 0 14px;
      }
      .lista {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .item {
        background: var(--p-surface-2);
        border-radius: 10px;
        padding: 14px 16px;
      }
      .item--clicable { padding: 0; }
      .item__accion {
        display: block;
        width: 100%;
        padding: 14px 16px;
        border: 0;
        border-radius: 10px;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: left;
        text-decoration: none;
        cursor: pointer;
      }
      .item__accion:focus-visible { outline: 2px solid var(--p-link); outline-offset: 2px; }
      .item__accion:hover .item__abrir { text-decoration: underline; }
      .item__titulo {
        display: block;
        font-weight: 700;
        color: var(--p-ink);
        margin: 0;
      }
      .item__meta {
        display: block;
        font-size: 0.75rem;
        color: var(--p-muted);
        margin: 2px 0 6px;
      }
      .encuentro {
        border-left: 4px solid #eaa617;
        margin-bottom: 18px;
      }
      .encuentro__etiqueta {
        font-size: 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--p-warn);
        font-weight: 700;
        margin: 0 0 4px;
      }
      .encuentro__acciones {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        margin-top: 12px;
      }
      .boton {
        display: inline-flex;
        align-items: center;
        height: 34px;
        padding: 0 14px;
        border-radius: 8px;
        background: #1f4e8c;
        color: #fff;
        font-size: 0.8rem;
        font-weight: 700;
        text-decoration: none;
      }
      .boton--secundario {
        background: var(--p-surface);
        color: var(--p-ink);
        border: 1.5px solid var(--p-border-strong);
      }
      .ofertas {
        margin-bottom: 18px;
      }
      .encuestas { margin-bottom: 18px; }
      .encuestas .boton { margin-top: 6px; }
      .card__fila {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
      }
      .enlace {
        font-size: 0.85rem;
        font-weight: 700;
        color: var(--p-link);
        text-decoration: none;
      }
      .item__texto {
        display: block;
        font-size: 0.86rem;
        color: var(--p-ink);
        margin: 0;
      }
      .item__abrir {
        display: block;
        margin-top: 8px;
        color: var(--p-link);
        font-size: 0.78rem;
        font-weight: 700;
      }
    `,
  ],
})
export class EgresadoInicioComponent {
  readonly auth = inject(AuthService);

  private readonly http = inject(HttpClient);
  readonly notificaciones = inject(NotificacionesService);

  readonly comunicaciones = signal<ComunicacionInicio[]>([]);
  readonly encuentros = signal<Actividad[]>([]);
  readonly encuestasPendientes = signal<EncuestaInicio[]>([]);
  readonly cargandoEncuestas = signal(true);
  readonly errorEncuestas = signal<string | null>(null);
  readonly errorActualizacionSituacion = signal<string | null>(null);
  readonly mesesDesdeSituacion = signal<number | null>(null);
  readonly mostrarAvisoSituacion = computed(
    () => (this.mesesDesdeSituacion() ?? 0) >= 6,
  );
  readonly fechaHora = fechaHora;
  readonly ofertas = signal<Oferta[]>([]);
  readonly etiquetaTipoOferta = etiquetaTipoOferta;
  readonly fechaPlazo = fechaPlazo;

  constructor() {
    this.http
      .get<PaginaOfertas>(`${API_URL}/ofertas`, { params: { por_pagina: 3 } })
      .subscribe({ next: (r) => this.ofertas.set(r.datos), error: () => this.ofertas.set([]) });
    this.http
      .get<Actividad[]>(`${API_URL}/actividades`, { params: { proximas: true } })
      .subscribe((lista) => this.encuentros.set(lista.filter((a) => a.tipo === 'ENCUENTRO_EGRESADOS')));
    this.http.get<EncuestaInicio[]>(`${API_URL}/encuestas`).subscribe({
      next: (lista) => {
        this.encuestasPendientes.set(lista.filter((encuesta) => !encuesta.respondida));
        this.cargandoEncuestas.set(false);
      },
      error: (err) => {
        this.errorEncuestas.set(mensajeError(err, 'No fue posible cargar las encuestas pendientes.'));
        this.cargandoEncuestas.set(false);
      },
    });
    this.http.get<PerfilActualizacion>(`${API_URL}/egresados/me`).subscribe({
      next: (perfil) => {
        this.mesesDesdeSituacion.set(
          perfil.ultima_actualizacion_situacion_laboral
            ? mesesCompletosDesde(perfil.ultima_actualizacion_situacion_laboral)
            : null,
        );
      },
      error: (err) =>
        this.errorActualizacionSituacion.set(
          mensajeError(err, 'No fue posible consultar la fecha de actualización laboral.'),
        ),
    });
    this.http.get<{ datos: ComunicacionApiInicio[] }>(`${API_URL}/comunicaciones/mis-comunicaciones`).subscribe({
      next: (res) =>
        this.comunicaciones.set(
          res.datos.map((c) => ({
            id: c.id_comunicacion,
            titulo: c.titulo,
            meta: `${new Date(c.fecha_publicacion).toLocaleDateString('es-CL')} · ${
              c.funcionario ? `${c.funcionario.nombres} ${c.funcionario.apellido_paterno}` : 'Secretaría DICI'
            }`,
            texto: c.contenido,
            tipo_destino: c.tipo_destino,
            id_destino: c.id_destino,
          })),
        ),
    });
  }

  abrirComunicacion(c: ComunicacionInicio): void {
    this.notificaciones.navegarDestino(c.tipo_destino, c.id_destino, c.id);
  }
}
