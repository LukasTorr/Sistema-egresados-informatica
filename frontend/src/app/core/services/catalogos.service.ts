import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

import { API_URL } from '../api';

export interface Especialidad {
  id_especialidad: number;
  nombre: string;
}

/**
 * Catálogos que cambian muy poco (especialidades). Se piden una sola vez por sesión
 * y los comparten todas las pantallas, en vez de repetir la petición en cada una.
 */
@Injectable({ providedIn: 'root' })
export class CatalogosService {
  private readonly http = inject(HttpClient);
  private readonly _especialidades = signal<Especialidad[]>([]);
  private pedidas = false;

  /** Lista de especialidades; se carga la primera vez que alguien la usa. */
  get especialidades() {
    if (!this.pedidas) {
      this.pedidas = true;
      this.http.get<Especialidad[]>(`${API_URL}/especialidades`).subscribe({
        next: (lista) => this._especialidades.set(lista),
        error: () => (this.pedidas = false), // se reintenta en la próxima pantalla
      });
    }
    return this._especialidades.asReadonly();
  }
}
