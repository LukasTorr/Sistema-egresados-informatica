import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';

import { RouterLink } from '@angular/router';

import { API_URL } from '../../../core/api';
import { Actividad, fechaHora } from '../../gestion/actividades/actividades.model';
import { AuthService } from '../../../core/services/auth.service';
import { Oferta, PaginaOfertas, etiquetaTipoOferta, fechaPlazo } from '../../gestion/ofertas/ofertas.model';

@Component({
  selector: 'app-egresado-inicio',
  standalone: true,
  imports: [RouterLink],
  template: `
    <h1 class="titulo">Hola, {{ auth.usuarioActual()?.nombres }}</h1>
    <p class="subtitulo">
      Novedades del Departamento de Ingeniería en Computación e Informática
    </p>

    <div class="banner">
      <div>
        <p class="banner__titulo">
          Tu situación laboral no se actualiza hace 7 meses
        </p>
        <p class="banner__texto">
          Mantener tu perfil al día ayuda a la carrera en su proceso de
          acreditación y te permite recibir ofertas pertinentes.
        </p>
      </div>
    </div>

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
            <li class="item">
              <p class="item__titulo">{{ o.titulo }}</p>
              <p class="item__meta">{{ etiquetaTipoOferta(o.tipo) }} · {{ o.empresa }} · postula hasta el {{ fechaPlazo(o.fecha_cierre) }}</p>
            </li>
          }
        </ul>
      </article>
    }

    <article class="card">
      <h2 class="card__titulo">Comunicaciones del departamento</h2>
      <ul class="lista">
        @for (c of comunicaciones(); track c.id) {
          <li class="item">
            <p class="item__titulo">{{ c.titulo }}</p>
            <p class="item__meta">{{ c.meta }}</p>
            <p class="item__texto">{{ c.texto }}</p>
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
      .item__titulo {
        font-weight: 700;
        color: var(--p-ink);
        margin: 0;
      }
      .item__meta {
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
        font-size: 0.86rem;
        color: var(--p-ink);
        margin: 0;
      }
    `,
  ],
})
export class EgresadoInicioComponent {
  readonly auth = inject(AuthService);

  private readonly http = inject(HttpClient);

  readonly comunicaciones = signal<{ id: number; titulo: string; meta: string; texto: string }[]>([]);
  readonly encuentros = signal<Actividad[]>([]);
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
    this.http.get<{ datos: any[] }>(`${API_URL}/comunicaciones/mis-comunicaciones`).subscribe({
      next: (res) =>
        this.comunicaciones.set(
          res.datos.map((c) => ({
            id: c.id_comunicacion,
            titulo: c.titulo,
            meta: `${new Date(c.fecha_publicacion).toLocaleDateString('es-CL')} · ${
              c.funcionario ? `${c.funcionario.nombres} ${c.funcionario.apellido_paterno}` : 'Secretaría DICI'
            }`,
            texto: c.contenido,
          })),
        ),
    });
  }
}
