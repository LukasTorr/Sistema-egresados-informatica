import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Observable, map, switchMap, tap, throwError } from 'rxjs';

import { API_URL } from '../api';
import {
  CredencialesLogin,
  RolCuenta,
  RolUsuario,
  UsuarioAutenticado,
} from '../models/usuario.model';

const CLAVE_STORAGE = 'sse_usuario';

const CARGOS: Record<string, string> = {
  JEFE_CARRERA: 'Jefatura de Carrera',
  SECRETARIA: 'Secretaría DICI',
  COORDINADOR: 'Coordinación',
  DOCENTE: 'Docente',
  OTRO: 'Funcionario DICI',
};

/** La cuenta inicial del sistema (rol ADMINISTRADOR sin cargo de Jefatura) se muestra como "Administrador". */
function etiquetaCargo(rol: string, cargo: string): string {
  if (rol === 'ADMINISTRADOR' && cargo !== 'JEFE_CARRERA') return 'Administrador';
  return CARGOS[cargo] ?? cargo;
}

interface RespuestaLogin {
  access_token: string;
  usuario: {
    id_cuenta: number;
    correo: string;
    rol: RolCuenta;
    id_egresado?: number;
    id_funcionario?: number;
    debe_cambiar_contrasena?: boolean;
  };
}

interface RespuestaPerfil {
  id_cuenta: number;
  correo: string;
  rol: RolCuenta;
  funcionario: {
    nombres: string;
    apellido_paterno: string;
    apellido_materno: string | null;
    cargo: string;
  } | null;
  egresado: {
    id_egresado: number;
    rut: string;
    nombres: string;
    apellido_paterno: string;
  } | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  readonly usuarioActual = signal<UsuarioAutenticado | null>(null);

  readonly esAdmin = computed(() => {
    const rol = this.usuarioActual()?.rol;
    return rol === 'secretaria' || rol === 'jefe_carrera';
  });

  constructor() {
    try {
      const guardado = sessionStorage.getItem(CLAVE_STORAGE);
      if (guardado) {
        this.usuarioActual.set(JSON.parse(guardado) as UsuarioAutenticado);
      }
    } catch {}

    effect(() => {
      const u = this.usuarioActual();
      try {
        if (u) {
          sessionStorage.setItem(CLAVE_STORAGE, JSON.stringify(u));
        } else {
          sessionStorage.removeItem(CLAVE_STORAGE);
        }
      } catch {}
    });
  }

  rutaInicio(rol: RolUsuario): string {
    switch (rol) {
      case 'secretaria':
        return '/secretaria';
      case 'administrador':
      case 'jefe_carrera':
        return '/jefatura';
      default:
        return '/egresado';
    }
  }

  login(credenciales: CredencialesLogin): Observable<UsuarioAutenticado> {
    if (!credenciales.usuario?.trim() || !credenciales.clave) {
      return throwError(() => new Error('Ingresa tu correo o RUT y tu contraseña.'));
    }

    return this.http
      .post<RespuestaLogin>(`${API_URL}/auth/login`, {
        usuario: credenciales.usuario.trim(),
        contrasena: credenciales.clave,
      })
      .pipe(
        switchMap((res) =>
          this.http
            .get<RespuestaPerfil>(`${API_URL}/auth/perfil`, {
              headers: new HttpHeaders({ Authorization: `Bearer ${res.access_token}` }),
            })
            .pipe(map((perfil) => this.armarUsuario(res, perfil))),
        ),
      );
  }

  // Al cambiar la contraseña el backend entrega un token nuevo (el anterior solo servía para cambiarla).
  cambiarContrasena(actual: string, nueva: string): Observable<unknown> {
    return this.http
      .patch<{ access_token?: string }>(`${API_URL}/auth/contrasena`, {
        contrasena_actual: actual,
        contrasena_nueva: nueva,
      })
      .pipe(
        tap((res) =>
          this.usuarioActual.update((u) =>
            u ? { ...u, token: res.access_token ?? u.token, debeCambiarContrasena: false } : u,
          ),
        ),
      );
  }

  cambiarCorreo(correo: string, contrasenaActual: string): Observable<unknown> {
    return this.http.patch<{ correo: string; access_token: string }>(`${API_URL}/egresados/me/correo`, {
      correo,
      contrasena_actual: contrasenaActual,
    }).pipe(
      tap((res) => this.usuarioActual.update((u) =>
        u ? { ...u, correo: res.correo, token: res.access_token } : u,
      )),
    );
  }

  cerrarSesion(): void {
    this.usuarioActual.set(null);
  }

  private armarUsuario(res: RespuestaLogin, perfil: RespuestaPerfil): UsuarioAutenticado {
    const { usuario } = res;
    const f = perfil.funcionario;
    const e = perfil.egresado;

    // Los actores del personal son dos: Jefatura de Carrera (todos los permisos) y Secretaría.
    let rol: RolUsuario = 'egresado';
    if (usuario.rol === 'ADMINISTRADOR' || f?.cargo === 'JEFE_CARRERA') rol = 'jefe_carrera';
    else if (usuario.rol === 'FUNCIONARIO') rol = 'secretaria';

    return {
      id: String(usuario.id_cuenta),
      nombres: f?.nombres ?? e?.nombres ?? usuario.correo,
      apellidos: f ? [f.apellido_paterno, f.apellido_materno].filter(Boolean).join(' ') : e?.apellido_paterno ?? '',
      rut: e?.rut ?? '',
      correo: usuario.correo,
      rol,
      rolCuenta: usuario.rol,
      token: res.access_token,
      idEgresado: usuario.id_egresado,
      idFuncionario: usuario.id_funcionario,
      debeCambiarContrasena: usuario.debe_cambiar_contrasena ?? false,
      cargo: f ? etiquetaCargo(usuario.rol, f.cargo) : undefined,
    };
  }
}
