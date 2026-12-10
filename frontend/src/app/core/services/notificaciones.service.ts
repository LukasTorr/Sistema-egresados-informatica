import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { API_URL, mensajeError } from '../api';
import { fechaCorta } from '../formato';
import { AuthService } from './auth.service';

export type TipoDestinoNotificacion = 'GENERAL' | 'ACTIVIDAD' | 'SESION' | 'OFERTA' | 'ENCUESTA';

export interface Notificacion {
  id: number;
  id_notificacion: number | null;
  id_comunicacion: number;
  titulo: string;
  texto: string;
  fecha: string;
  autor: string;
  leida: boolean;
  tipo_destino: TipoDestinoNotificacion;
  id_destino: number | null;
}

interface ComunicacionApi {
  id_comunicacion: number;
  titulo: string;
  contenido: string;
  fecha_publicacion: string;
  tipo_destino?: TipoDestinoNotificacion;
  id_destino?: number | null;
  funcionario?: { nombres: string; apellido_paterno: string } | null;
}

interface NotificacionApi {
  id_notificacion: number;
  leida: boolean;
  fecha_entrega: string;
  comunicacion: ComunicacionApi;
}

@Injectable({ providedIn: 'root' })
export class NotificacionesService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly lista = signal<Notificacion[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  readonly noLeidas = computed(() => this.lista().filter((n) => !n.leida).length);

  esNueva(n: Notificacion): boolean {
    return !n.leida;
  }

  cargar(marcarVisiblesComoLeidas = false): void {
    const usuario = this.auth.usuarioActual();
    if (!usuario) return;

    this.cargando.set(true);
    this.error.set(null);
    if (usuario.rol === 'egresado') {
      this.http
        .get<{ datos: NotificacionApi[] }>(`${API_URL}/comunicaciones/notificaciones`, {
          params: { por_pagina: 8 },
        })
        .subscribe({
          next: (res) => {
            this.lista.set(
              res.datos.map((n) => this.adaptar(n.comunicacion, n.id_notificacion, n.leida, n.fecha_entrega)),
            );
            this.cargando.set(false);
            if (marcarVisiblesComoLeidas) this.marcarVisiblesLeidas();
          },
          error: () => {
            this.cargando.set(false);
            this.error.set('No se pudieron cargar las notificaciones.');
          },
        });
      return;
    }

    this.http
      .get<{ datos: ComunicacionApi[] }>(`${API_URL}/comunicaciones`, { params: { por_pagina: 8 } })
      .subscribe({
        next: (res) => {
          this.lista.set(res.datos.map((c) => this.adaptar(c, null, true, c.fecha_publicacion)));
          this.cargando.set(false);
        },
        error: () => {
          this.cargando.set(false);
          this.error.set('No se pudieron cargar las notificaciones.');
        },
      });
  }

  marcarVisiblesLeidas(): void {
    const ids = this.lista().flatMap((n) =>
      !n.leida && n.id_notificacion !== null ? [n.id_notificacion] : [],
    );
    if (!ids.length) return;
    this.http.patch(`${API_URL}/comunicaciones/notificaciones/leidas`, { ids_notificacion: ids }).subscribe({
      next: () => this.actualizarLeidas(ids),
      error: () => this.error.set('No se pudieron marcar como leídas las notificaciones visibles.'),
    });
  }

  marcarTodasLeidas(): void {
    if (this.auth.usuarioActual()?.rol !== 'egresado') {
      this.lista.update((lista) => lista.map((n) => ({ ...n, leida: true })));
      return;
    }
    this.http.patch(`${API_URL}/comunicaciones/notificaciones/leidas/todas`, {}).subscribe({
      next: () => this.lista.update((lista) => lista.map((n) => ({ ...n, leida: true }))),
      error: () => this.error.set('No se pudieron marcar todas como leídas.'),
    });
  }

  marcarLeida(id_notificacion: number): void {
    this.http.patch(`${API_URL}/comunicaciones/notificaciones/${id_notificacion}/leida`, {}).subscribe({
      next: () => this.actualizarLeidas([id_notificacion]),
      error: () => this.error.set('No se pudo marcar la notificación como leída.'),
    });
  }

  navegarDestino(tipo: TipoDestinoNotificacion, id_destino: number | null, id_comunicacion: number): void {
    const usuario = this.auth.usuarioActual();
    if (!usuario) return;
    const egresado = usuario.rol === 'egresado';
    const base = this.auth.rutaInicio(usuario.rol);

    if (tipo === 'GENERAL') {
      this.router.navigate(
        egresado ? ['/egresado/notificaciones/comunicacion', id_comunicacion] : [`${base}/comunicaciones`],
      );
      return;
    }
    if (!id_destino) {
      this.error.set('La comunicación no tiene un destino disponible.');
      return;
    }
    if (tipo === 'ENCUESTA') {
      this.abrirEncuesta(id_destino, egresado, base);
      return;
    }
    if (egresado) {
      this.router.navigate(['/egresado/notificaciones', tipo.toLowerCase(), id_destino]);
      return;
    }
    const ruta =
      tipo === 'ACTIVIDAD'
        ? `${base}/actividades/${id_destino}`
        : tipo === 'SESION'
          ? `${base}/actividades`
          : `${base}/ofertas`;
    this.router.navigate([ruta]);
  }

  private actualizarLeidas(ids: number[]): void {
    const leidas = new Set(ids);
    this.lista.update((lista) =>
      lista.map((n) => (n.id_notificacion !== null && leidas.has(n.id_notificacion) ? { ...n, leida: true } : n)),
    );
  }

  private abrirEncuesta(id_encuesta: number, egresado: boolean, base: string): void {
    const popup = egresado ? window.open('about:blank', '_blank') : null;
    if (popup) popup.opener = null;
    this.http.get<{ modalidad: 'PLATAFORMA' | 'FORMS'; url_forms: string | null }>(
      `${API_URL}/encuestas/${id_encuesta}`,
    ).subscribe({
      next: (encuesta) => {
        if (encuesta.modalidad === 'FORMS' && encuesta.url_forms) {
          let destino: URL;
          try {
            destino = new URL(encuesta.url_forms);
          } catch {
            popup?.close();
            this.error.set('El enlace externo de la encuesta no es válido.');
            return;
          }
          if (destino.protocol !== 'https:' && destino.protocol !== 'http:') {
            popup?.close();
            this.error.set('El enlace externo de la encuesta no es seguro.');
            return;
          }
          if (popup) popup.location.href = destino.href;
          else window.location.assign(destino.href);
          return;
        }
        popup?.close();
        this.router.navigate(
          egresado ? ['/egresado/encuestas', id_encuesta] : [`${base}/encuestas`, id_encuesta],
        );
      },
      error: (err) => {
        popup?.close();
        this.error.set(mensajeError(err, 'No se pudo abrir la encuesta.'));
      },
    });
  }

  private adaptar(
    c: ComunicacionApi,
    id_notificacion: number | null,
    leida: boolean,
    fecha: string,
  ): Notificacion {
    return {
      id: id_notificacion ?? c.id_comunicacion,
      id_notificacion,
      id_comunicacion: c.id_comunicacion,
      titulo: c.titulo,
      texto: c.contenido,
      fecha: fechaCorta(fecha),
      autor: c.funcionario ? `${c.funcionario.nombres} ${c.funcionario.apellido_paterno}` : 'Secretaría DICI',
      leida,
      tipo_destino: c.tipo_destino ?? 'GENERAL',
      id_destino: c.id_destino ?? null,
    };
  }
}
