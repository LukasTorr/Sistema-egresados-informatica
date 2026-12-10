import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { fechaHora } from '../../gestion/actividades/actividades.model';

interface SesionDetalle {
  id_sesion: number;
  titulo: string;
  fecha_inicio: string;
  fecha_termino: string | null;
  lugar: string | null;
  asistio: boolean;
}

type Detalle =
  | {
      kind: 'actividad';
      id_actividad: number;
      nombre: string;
      objetivo: string;
      descripcion: string | null;
      inscrito: boolean;
      sesiones: SesionDetalle[];
    }
  | {
      kind: 'sesion';
      id_sesion: number;
      titulo: string;
      fecha_inicio: string;
      fecha_termino: string | null;
      lugar: string | null;
      asistio: boolean;
      actividad: { id_actividad: number; nombre: string; objetivo: string; descripcion: string | null };
    }
  | {
      kind: 'oferta';
      id_oferta: number;
      titulo: string;
      empresa: string;
      descripcion: string | null;
      requisitos: string | null;
      ubicacion: string | null;
      tipo: string;
      fecha_cierre: string | null;
      url_postulacion: string | null;
      correo_contacto: string | null;
      imagen_archivo: string | null;
    }
  | {
      kind: 'comunicacion';
      titulo: string;
      contenido: string;
      fecha_publicacion: string;
      funcionario: { nombres: string; apellido_paterno: string } | null;
    };

@Component({
  selector: 'app-detalle-notificacion',
  standalone: true,
  imports: [RouterLink],
  template: `
    <p class="volver"><a routerLink="/egresado">← Volver al inicio</a></p>
    @if (error()) { <div class="alert alert--error" role="alert">{{ error() }}</div> }
    @if (detalle(); as d) {
      @switch (d.kind) {
        @case ('actividad') {
          <header class="head">
            <h1 class="head__title">{{ d.nombre }}</h1>
            <p class="head__subtitle">{{ d.objetivo }}</p>
          </header>
          @if (d.descripcion) { <p class="texto">{{ d.descripcion }}</p> }
          <section class="card">
            <h2 class="card__title">Sesiones</h2>
            @for (s of d.sesiones; track s.id_sesion) {
              <article class="sesion">
                <strong>{{ s.titulo }}</strong>
                <p class="texto-suave">{{ fechaHora(s.fecha_inicio) }}@if (s.fecha_termino) { – {{ fechaHora(s.fecha_termino) }} }@if (s.lugar) { · {{ s.lugar }} }</p>
                <span class="estado" [class.estado--pendiente]="!s.asistio">{{ s.asistio ? 'Asistencia registrada' : 'Sin asistencia registrada' }}</span>
              </article>
            }
          </section>
        }
        @case ('sesion') {
          <header class="head">
            <h1 class="head__title">{{ d.actividad.nombre }}</h1>
            <p class="head__subtitle">Sesión: {{ d.titulo }}</p>
          </header>
          <section class="card">
            <p><strong>Horario:</strong> {{ fechaHora(d.fecha_inicio) }}@if (d.fecha_termino) { – {{ fechaHora(d.fecha_termino) }} }</p>
            @if (d.lugar) { <p><strong>Lugar:</strong> {{ d.lugar }}</p> }
            <p><strong>Asistencia:</strong> {{ d.asistio ? 'Registrada' : 'Sin registro' }}</p>
            <p>{{ d.actividad.objetivo }}</p>
            @if (d.actividad.descripcion) { <p>{{ d.actividad.descripcion }}</p> }
            <a class="btn btn--outline" [routerLink]="['/egresado/notificaciones/actividad', d.actividad.id_actividad]">Ver actividad y todas sus sesiones</a>
          </section>
        }
        @case ('oferta') {
          <header class="head">
            <h1 class="head__title">{{ d.titulo }}</h1>
            <p class="head__subtitle">{{ d.empresa }}@if (d.ubicacion) { · {{ d.ubicacion }} }</p>
          </header>
          @if (d.imagen_archivo) {
            <img class="afiche" [src]="apiUrl + '/ofertas/' + d.id_oferta + '/imagen'" [alt]="'Afiche de ' + d.titulo" />
          }
          <section class="card">
            @if (d.descripcion) { <p>{{ d.descripcion }}</p> }
            <h2 class="card__title">Requisitos</h2>
            <p class="texto texto--pre">{{ d.requisitos }}</p>
            @if (d.fecha_cierre) { <p class="texto-suave">Postulaciones hasta {{ fechaHora(d.fecha_cierre) }}</p> }
            <div class="acciones">
              @if (d.url_postulacion) { <a class="btn btn--primary" [href]="d.url_postulacion" target="_blank" rel="noopener noreferrer">Postular</a> }
              @if (d.correo_contacto) { <a class="btn btn--outline" [href]="'mailto:' + d.correo_contacto">Contactar</a> }
            </div>
          </section>
        }
        @case ('comunicacion') {
          <header class="head">
            <h1 class="head__title">{{ d.titulo }}</h1>
            <p class="head__subtitle">{{ fechaHora(d.fecha_publicacion) }} · {{ d.funcionario ? d.funcionario.nombres + ' ' + d.funcionario.apellido_paterno : 'Departamento ICCI' }}</p>
          </header>
          <section class="card texto texto--pre">{{ d.contenido }}</section>
        }
      }
    }
  `,
  styles: [
    `
      .volver { margin: 0 0 14px; }
      .sesion { padding: 12px 0; border-bottom: 1px solid var(--p-border); }
      .sesion:last-child { border-bottom: 0; }
      .afiche { display: block; max-width: 100%; max-height: 420px; object-fit: contain; margin: 0 auto 16px; border-radius: 10px; }
      .texto--pre { white-space: pre-line; }
    `,
  ],
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', '../../gestion/gestion.css'],
})
export class DetalleNotificacionComponent {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);

  readonly apiUrl = API_URL;
  readonly fechaHora = fechaHora;
  readonly detalle = signal<Detalle | null>(null);
  readonly error = signal<string | null>(null);

  constructor() {
    const tipo = this.route.snapshot.paramMap.get('tipo');
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!tipo || !Number.isInteger(id) || id < 1) {
      this.error.set('El destino de la notificación no es válido.');
      return;
    }
    if (tipo === 'actividad') {
      this.http.get<Omit<Extract<Detalle, { kind: 'actividad' }>, 'kind'>>(`${API_URL}/actividades/${id}`).subscribe({
        next: (recurso) => this.detalle.set({ ...recurso, kind: tipo }),
        error: (err) => this.error.set(mensajeError(err, 'No fue posible abrir la actividad.')),
      });
    } else if (tipo === 'sesion') {
      this.http
        .get<Omit<Extract<Detalle, { kind: 'sesion' }>, 'kind'>>(`${API_URL}/actividades/sesiones/${id}`)
        .subscribe({
          next: (recurso) => this.detalle.set({ ...recurso, kind: tipo }),
          error: (err) => this.error.set(mensajeError(err, 'No fue posible abrir la sesión.')),
        });
    } else if (tipo === 'oferta') {
      this.http.get<Omit<Extract<Detalle, { kind: 'oferta' }>, 'kind'>>(`${API_URL}/ofertas/${id}`).subscribe({
        next: (recurso) => this.detalle.set({ ...recurso, kind: tipo }),
        error: (err) => this.error.set(mensajeError(err, 'No fue posible abrir la oferta.')),
      });
    } else if (tipo === 'comunicacion') {
      this.http
        .get<Omit<Extract<Detalle, { kind: 'comunicacion' }>, 'kind'>>(`${API_URL}/comunicaciones/${id}`)
        .subscribe({
          next: (recurso) => this.detalle.set({ ...recurso, kind: tipo }),
          error: (err) => this.error.set(mensajeError(err, 'No fue posible abrir la comunicación.')),
        });
    } else {
      this.error.set('El tipo de destino no es compatible.');
    }
  }
}
