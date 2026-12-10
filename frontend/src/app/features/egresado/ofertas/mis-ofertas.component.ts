import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import {
  Oferta,
  PaginaOfertas,
  TIPOS_OFERTA,
  diasRestantes,
  etiquetaTipoOferta,
  fechaPlazo,
} from '../../gestion/ofertas/ofertas.model';

/** HU-06: el egresado consulta las ofertas vigentes y postula directo a la empresa. */
@Component({
  selector: 'app-mis-ofertas',
  standalone: true,
  imports: [RouterLink],
  template: `
    <header class="head">
      <h1 class="head__title">Ofertas laborales</h1>
      <p class="head__subtitle">Prácticas y oportunidades de trabajo publicadas por el departamento</p>
    </header>

    @if (error()) {
      <div class="alert alert--error" role="alert">{{ error() }}</div>
    }

    <div class="filtros">
      <input
        type="search"
        placeholder="Buscar cargo, empresa o requisito…"
        (keydown.enter)="buscar($any($event.target).value)"
        (search)="buscar($any($event.target).value)"
      />
      <div class="chips">
        <button type="button" class="chip" [class.chip--activo]="!tipo()" (click)="filtrarTipo(null)">Todas</button>
        @for (t of tipos; track t.valor) {
          <button type="button" class="chip" [class.chip--activo]="tipo() === t.valor" (click)="filtrarTipo(t.valor)">
            {{ t.etiqueta }}
          </button>
        }
      </div>
    </div>

    <p class="texto-suave total">{{ total() }} oferta(s) vigente(s)</p>

    @for (o of ofertas(); track o.id_oferta) {
      <article class="card oferta">
        @if (o.imagen_archivo) {
          <img class="oferta__afiche" [src]="apiUrl + '/ofertas/' + o.id_oferta + '/imagen'" [alt]="'Afiche de ' + o.titulo" />
        }
        <div class="head--fila">
          <div>
            <p class="oferta__tipo">{{ etiquetaTipo(o.tipo) }}</p>
            <h2 class="card__title">
              <a class="oferta__titulo-link" [routerLink]="['/egresado/notificaciones/oferta', o.id_oferta]">{{ o.titulo }}</a>
            </h2>
            <p class="texto-suave">{{ o.empresa }}@if (o.ubicacion) { · {{ o.ubicacion }} }</p>
          </div>
          <span class="estado" [class.estado--pendiente]="urgente(o)">{{ plazo(o) }}</span>
        </div>

        @if (abierta() === o.id_oferta) {
          @if (o.descripcion) {
            <p class="oferta__seccion">Descripción</p>
            <p class="texto texto--pre">{{ o.descripcion }}</p>
          }
          <p class="oferta__seccion">Requisitos</p>
          <p class="texto texto--pre">{{ o.requisitos }}</p>
          <p class="texto-suave">Postula hasta el {{ fechaPlazo(o.fecha_cierre) }}.</p>
        } @else {
          <p class="texto oferta__resumen">{{ o.requisitos }}</p>
        }

        <div class="acciones acciones--inicio">
          @if (o.url_postulacion) {
            <a class="btn btn--primary" [href]="o.url_postulacion" target="_blank" rel="noopener">Postular</a>
          }
          @if (o.correo_contacto) {
            <a class="btn btn--outline" [href]="'mailto:' + o.correo_contacto + '?subject=' + asunto(o)">
              {{ o.url_postulacion ? 'Escribir a ' + o.correo_contacto : 'Postular por correo' }}
            </a>
          }
          <a class="btn-tabla" [routerLink]="['/egresado/notificaciones/oferta', o.id_oferta]">Abrir detalle</a>
          <button type="button" class="btn-tabla" (click)="abierta.set(abierta() === o.id_oferta ? null : o.id_oferta)">
            {{ abierta() === o.id_oferta ? 'Ver menos' : 'Vista rápida' }}
          </button>
        </div>
      </article>
    } @empty {
      <p class="texto-suave">No hay ofertas vigentes con ese filtro por ahora.</p>
    }

    @if (totalPaginas() > 1) {
      <div class="paginacion">
        <button type="button" class="btn-tabla" [disabled]="pagina() === 1" (click)="irA(pagina() - 1)">← Anterior</button>
        <span class="texto-suave">Página {{ pagina() }} de {{ totalPaginas() }}</span>
        <button type="button" class="btn-tabla" [disabled]="pagina() === totalPaginas()" (click)="irA(pagina() + 1)">Siguiente →</button>
      </div>
    }
  `,
  styles: [
    `
      .filtros { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; margin-bottom: 8px; }
      .filtros input {
        height: 38px; padding: 0 12px; border: 1.5px solid var(--p-border-strong); border-radius: 8px;
        background: var(--p-surface); color: var(--p-ink); flex: 1 1 260px;
      }
      .chips { display: flex; gap: 6px; flex-wrap: wrap; }
      .chip {
        height: 32px; padding: 0 12px; border-radius: 999px; border: 1.5px solid var(--p-border-strong);
        background: var(--p-surface); color: var(--p-ink); font-size: 0.8rem; cursor: pointer;
      }
      .chip--activo { background: #1f4e8c; border-color: #1f4e8c; color: #fff; }
      .total { margin: 6px 0 12px; }
      .oferta { margin-bottom: 12px; }
      .oferta__titulo-link { color: inherit; text-decoration: none; }
      .oferta__titulo-link:hover { color: var(--p-link); text-decoration: underline; }
      .oferta__afiche { display: block; max-width: 100%; max-height: 360px; object-fit: contain; margin: 0 auto 12px; border-radius: 8px; }
      .oferta__tipo { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.06em; color: var(--p-muted); margin: 0 0 2px; }
      .oferta__seccion { font-size: 0.78rem; font-weight: 700; color: var(--p-muted); margin: 12px 0 2px; }
      .oferta__resumen { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-top: 8px; }
      .texto--pre { white-space: pre-line; }
      .paginacion { display: flex; gap: 12px; align-items: center; justify-content: center; margin-top: 12px; }
    `,
  ],
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../../gestion/gestion.css'],
})
export class MisOfertasComponent {
  private readonly http = inject(HttpClient);

  readonly apiUrl = API_URL;
  readonly tipos = TIPOS_OFERTA;
  readonly etiquetaTipo = etiquetaTipoOferta;
  readonly fechaPlazo = fechaPlazo;

  readonly ofertas = signal<Oferta[]>([]);
  readonly total = signal(0);
  readonly pagina = signal(1);
  readonly totalPaginas = signal(1);
  readonly busqueda = signal('');
  readonly tipo = signal<string | null>(null);
  readonly abierta = signal<number | null>(null);
  readonly error = signal<string | null>(null);

  constructor() {
    this.cargar();
  }

  plazo(o: Oferta): string {
    const dias = diasRestantes(o.fecha_cierre);
    if (dias === null) return 'Sin plazo';
    if (dias === 0) return 'Cierra hoy';
    if (dias === 1) return 'Cierra mañana';
    return `Quedan ${dias} días`;
  }

  urgente(o: Oferta): boolean {
    const dias = diasRestantes(o.fecha_cierre);
    return dias !== null && dias <= 3;
  }

  asunto(o: Oferta): string {
    return encodeURIComponent(`Postulación: ${o.titulo}`);
  }

  buscar(texto: string): void {
    this.busqueda.set(texto.trim());
    this.irA(1);
  }

  filtrarTipo(tipo: string | null): void {
    this.tipo.set(tipo);
    this.irA(1);
  }

  irA(pagina: number): void {
    this.pagina.set(pagina);
    this.cargar();
  }

  private cargar(): void {
    const params: Record<string, string | number> = { pagina: this.pagina(), por_pagina: 10 };
    if (this.busqueda()) params['busqueda'] = this.busqueda();
    if (this.tipo()) params['tipo'] = this.tipo()!;
    this.http.get<PaginaOfertas>(`${API_URL}/ofertas`, { params }).subscribe({
      next: (r) => {
        this.ofertas.set(r.datos);
        this.total.set(r.total);
        this.totalPaginas.set(Math.max(r.total_paginas, 1));
      },
      error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar las ofertas.')),
    });
  }
}
