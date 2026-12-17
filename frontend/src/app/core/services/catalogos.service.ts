import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

import { API_URL } from '../api';

export interface Carrera {
  id_carrera: number;
  nombre: string;
}

/**
 * Catálogos que cambian muy poco (carreras). Se piden una sola vez por sesión
 * y los comparten todas las pantallas, en vez de repetir la petición en cada una.
 */
@Injectable({ providedIn: 'root' })
export class CatalogosService {
  private readonly http = inject(HttpClient);
  private readonly _carreras = signal<Carrera[]>([]);
  private pedidas = false;

  /** Lista de carreras; se carga la primera vez que alguien la usa. */
  get carreras() {
    if (!this.pedidas) {
      this.pedidas = true;
      this.http.get<Carrera[]>(`${API_URL}/carreras`).subscribe({
        next: (lista) => this._carreras.set(lista),
        error: () => (this.pedidas = false), // se reintenta en la próxima pantalla
      });
    }
    return this._carreras.asReadonly();
  }
}
