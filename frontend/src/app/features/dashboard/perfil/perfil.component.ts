import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { API_URL, mensajeError } from '../../../core/api';
import { AuthService } from '../../../core/services/auth.service';
import { OPCIONES_SEXO, SelectorComponent } from '../../../shared/selector/selector.component';

interface Telefono {
  id_telefono: number;
  telefono: string;
  es_principal: boolean;
}

interface Situacion {
  estado_laboral: string;
  empresa: string | null;
  cargo: string | null;
  rango_sueldo: string | null;
  es_actual: boolean;
}

interface Egresado {
  id_egresado: number;
  rut: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  sexo: 'HOMBRE' | 'MUJER' | null;
  fecha_nacimiento: string | null;
  ciudad_residencia: string | null;
  pais_residencia: string | null;
  region_residencia: string | null;
  localidad_pendiente_revision: boolean;
  anio_ingreso: number | null;
  anio_titulacion: number | null;
  fecha_titulacion: string | null;
  id_carrera: number | null;
  carrera: { nombre: string } | null;
  correos: { correo: string; es_principal: boolean }[];
  telefonos: Telefono[];
  situaciones: Situacion[];
}

interface SolicitudPerfil {
  etiqueta: string;
  solicitud: Observable<unknown>;
}

type TipoUbicacion = 'pais' | 'ciudad';

type ResultadoGuardado =
  | { etiqueta: string; exito: true }
  | { etiqueta: string; exito: false; error: unknown };

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, SelectorComponent],
  templateUrl: './perfil.component.html',
  styleUrls: ['../../secretaria/registrar/registrar-egresado.component.css', './perfil.component.css'],
})
export class PerfilComponent {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  readonly egresado = signal<Egresado | null>(null);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly mensajeOk = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly opcionesSexo = OPCIONES_SEXO;

  readonly estados = [
    { valor: 'EMPLEADO', etiqueta: 'Empleado/a' },
    { valor: 'INDEPENDIENTE', etiqueta: 'Independiente' },
    { valor: 'DESEMPLEADO', etiqueta: 'Buscando empleo' },
    { valor: 'ESTUDIANDO', etiqueta: 'Estudiando' },
    { valor: 'OTRO', etiqueta: 'Otro' },
  ];

  readonly rangos = [
    { valor: 'MENOS_500K', etiqueta: 'Menos de $500.000' },
    { valor: 'ENTRE_500K_1M', etiqueta: '$500.000 a $1.000.000' },
    { valor: 'ENTRE_1M_1_5M', etiqueta: '$1.000.000 a $1.500.000' },
    { valor: 'ENTRE_1_5M_2M', etiqueta: '$1.500.000 a $2.000.000' },
    { valor: 'ENTRE_2M_3M', etiqueta: '$2.000.000 a $3.000.000' },
    { valor: 'MAS_3M', etiqueta: 'Más de $3.000.000' },
    { valor: 'NO_INFORMA', etiqueta: 'Prefiero no informar' },
  ];

  readonly paises = signal<{ codigo: string; nombre: string }[]>([]);
  readonly regiones = signal<{ codigo: string; nombre: string }[]>([]);
  readonly opcionesRegiones = computed(() => [
    ...this.regiones().map((region) => ({ valor: region.codigo, etiqueta: region.nombre })),
    { valor: '__SIN_REGION__', etiqueta: 'No aparece / sin división' },
  ]);
  readonly ciudades = signal<string[]>([]);
  readonly cargandoRegiones = signal(false);
  readonly cargandoCiudades = signal(false);
  readonly menuUbicacion = signal<TipoUbicacion | null>(null);
  readonly opcionActiva = signal(-1);
  readonly limiteOpciones = signal(200);
  private paisCiudades?: string;
  private claveCiudades?: string;

  readonly form = this.fb.nonNullable.group({
    nombres: [''],
    apellido_paterno: [''],
    apellido_materno: [''],
    sexo: [''],
    pais_nombre: [''],
    region_residencia: [''],
    ciudad_residencia: [''],
    localidad_otra: [false],
    ciudad_otra: [''],
    correo: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    contrasena_correo: [''],
    telefono: [''],
    estado_laboral: [''],
    empresa: [''],
    cargo: [''],
    rango_sueldo: [''],
  });

  constructor() {
    this.http
      .get<{ codigo: string; nombre: string }[]>(`${API_URL}/ubicaciones/paises`)
      .subscribe({
        next: (p) => {
          this.paises.set(p);
          this.sincronizarPais();
        },
        error: (err) => this.error.set(mensajeError(err, 'No fue posible cargar los países.')),
      });
    this.cargar();
  }

  private codigoPais(nombre: string): string | undefined {
    const buscado = nombre.trim().toLowerCase();
    return this.paises().find((p) => p.nombre.toLowerCase() === buscado)?.codigo;
  }

  private sincronizarPais(): void {
    const e = this.egresado();
    if (!e || !this.paises().length || this.form.controls.pais_nombre.value) return;
    const pais = this.paises().find((p) => p.codigo === e.pais_residencia);
    if (!pais) return;
    this.form.patchValue({ pais_nombre: pais.nombre }, { emitEvent: false });
    this.cargarRegiones(pais.codigo);
    this.cargarCiudades(pais.codigo);
  }

  private cargarRegiones(codigo: string | undefined): void {
    this.regiones.set([]);
    if (!codigo) {
      this.cargandoRegiones.set(false);
      return;
    }
    this.cargandoRegiones.set(true);
    this.http.get<{ codigo: string; nombre: string }[]>(`${API_URL}/ubicaciones/regiones`, { params: { pais: codigo } })
      .subscribe({
        next: (regiones) => {
          if (codigo !== this.paisCiudades) return;
          this.regiones.set(regiones);
          this.cargandoRegiones.set(false);
        },
        error: (err) => {
          if (codigo !== this.paisCiudades) return;
          this.cargandoRegiones.set(false);
          this.error.set(mensajeError(err, 'No fue posible cargar las regiones.'));
        },
      });
  }

  private cargarCiudades(codigo: string | undefined): void {
    this.paisCiudades = codigo;
    const region = this.form.controls.region_residencia.value;
    const regionCodigo = region && region !== '__SIN_REGION__' ? region : '';
    const clave = `${codigo ?? ''}:${regionCodigo}`;
    this.claveCiudades = clave;
    this.ciudades.set([]);
    if (!codigo) {
      this.cargandoCiudades.set(false);
      return;
    }
    this.cargandoCiudades.set(true);
    this.http
      .get<string[]>(`${API_URL}/ubicaciones/ciudades`, { params: { pais: codigo, ...(regionCodigo ? { region: regionCodigo } : {}) } })
      .subscribe({
        next: (c) => {
          if (clave !== this.claveCiudades) return;
          this.ciudades.set(c);
          this.cargandoCiudades.set(false);
        },
        error: (err) => {
          if (clave !== this.claveCiudades) return;
          this.cargandoCiudades.set(false);
          this.error.set(mensajeError(err, 'No fue posible cargar las ciudades.'));
        },
      });
  }

  alCambiarPais(): void {
    const codigo = this.codigoPais(this.form.controls.pais_nombre.value);
    if (codigo && codigo === this.paisCiudades) return;
    this.form.patchValue({ region_residencia: '', ciudad_residencia: '', localidad_otra: false, ciudad_otra: '' });
    this.cargarCiudades(codigo);
    this.cargarRegiones(codigo);
  }

  alCambiarRegion(): void {
    this.form.patchValue({ ciudad_residencia: '', localidad_otra: false, ciudad_otra: '' });
    this.cargarCiudades(this.codigoPais(this.form.controls.pais_nombre.value));
  }

  private normalizarBusqueda(texto: string): string {
    return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  }

  opcionesUbicacion(tipo: TipoUbicacion): string[] {
    const texto = tipo === 'pais' ? this.form.controls.pais_nombre.value : this.form.controls.ciudad_residencia.value;
    const busqueda = this.normalizarBusqueda(texto);
    const opciones = tipo === 'pais' ? this.paises().map((pais) => pais.nombre) : this.ciudades();
    return opciones.filter((opcion) => this.normalizarBusqueda(opcion).includes(busqueda));
  }

  opcionesVisibles(tipo: TipoUbicacion): string[] {
    const opciones = this.opcionesUbicacion(tipo);
    return tipo === 'pais' ? opciones : opciones.slice(0, this.limiteOpciones());
  }

  mostrarMas(evento: Event): void {
    const contenedor = evento.target;
    if (contenedor instanceof HTMLElement && contenedor.scrollHeight - contenedor.scrollTop - contenedor.clientHeight < 60) {
      this.limiteOpciones.update((limite) => limite + 200);
    }
  }

  abrirSugerencias(tipo: TipoUbicacion): void {
    this.menuUbicacion.set(tipo);
    this.opcionActiva.set(-1);
    this.limiteOpciones.set(200);
  }

  cerrarSugerencias(): void {
    this.menuUbicacion.set(null);
    this.opcionActiva.set(-1);
  }

  seleccionarUbicacion(tipo: TipoUbicacion, valor: string): void {
    if (tipo === 'pais') {
      this.form.controls.pais_nombre.setValue(valor);
      this.alCambiarPais();
    } else {
      this.form.controls.ciudad_residencia.setValue(valor);
    }
    this.cerrarSugerencias();
  }

  navegarSugerencias(evento: KeyboardEvent, tipo: TipoUbicacion): void {
    if (evento.key === 'Escape') {
      this.cerrarSugerencias();
      return;
    }
    if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp' && evento.key !== 'Enter') return;
    if (evento.key === 'Enter' && this.menuUbicacion() !== tipo) return;
    const opciones = this.opcionesUbicacion(tipo);
    if (evento.key === 'Enter') {
      evento.preventDefault();
      const seleccion = opciones[this.opcionActiva() < 0 ? 0 : this.opcionActiva()];
      if (seleccion) {
        this.seleccionarUbicacion(tipo, seleccion);
      }
      return;
    }
    evento.preventDefault();
    this.menuUbicacion.set(tipo);
    if (!opciones.length) return;
    const paso = evento.key === 'ArrowDown' ? 1 : -1;
    const actual = this.opcionActiva();
    this.opcionActiva.set(actual < 0 ? (paso > 0 ? 0 : opciones.length - 1) : (actual + paso + opciones.length) % opciones.length);
    if (tipo === 'ciudad' && this.opcionActiva() >= this.limiteOpciones()) {
      this.limiteOpciones.set(this.opcionActiva() + 200);
    }
    setTimeout(() => document.getElementById(`${tipo}-opcion-${this.opcionActiva()}`)?.scrollIntoView({ block: 'nearest' }));
  }

  cambiarModoCiudad(otra: boolean): void {
    this.form.controls.localidad_otra.setValue(otra);
    this.cerrarSugerencias();
  }

  get paisInvalido(): boolean {
    const nombre = this.form.controls.pais_nombre.value.trim();
    return !!nombre && !this.codigoPais(nombre);
  }

  private ciudadEnCatalogo(ciudad: string): boolean {
    const buscada = this.normalizarBusqueda(ciudad);
    return this.ciudades().some((c) => this.normalizarBusqueda(c) === buscada);
  }

  get situacionActual(): Situacion | undefined {
    return this.egresado()?.situaciones.find((s) => s.es_actual);
  }

  get correoPrincipal(): string {
    const correos = this.egresado()?.correos ?? [];
    return (correos.find((c) => c.es_principal) ?? correos[0])?.correo ?? '';
  }

  get correoModificado(): boolean {
    return this.form.controls.correo.value.trim().toLowerCase() !== this.correoPrincipal.toLowerCase();
  }

  private cargar(alFinalizar?: (exito: boolean) => void): void {
    this.http.get<Egresado>(`${API_URL}/egresados/me`).subscribe({
      next: (e) => {
        this.egresado.set(e);
        this.cargando.set(false);
        const tel = e.telefonos.find((t) => t.es_principal) ?? e.telefonos[0];
        const sit = e.situaciones.find((s) => s.es_actual);
        this.form.reset({
          nombres: e.nombres,
          apellido_paterno: e.apellido_paterno,
          apellido_materno: e.apellido_materno ?? '',
          sexo: e.sexo ?? '',
          pais_nombre: '',
          region_residencia: e.region_residencia ?? '',
          ciudad_residencia: e.localidad_pendiente_revision ? '' : (e.ciudad_residencia ?? ''),
          localidad_otra: e.localidad_pendiente_revision,
          ciudad_otra: e.localidad_pendiente_revision ? (e.ciudad_residencia ?? '') : '',
          correo: (e.correos.find((c) => c.es_principal) ?? e.correos[0])?.correo ?? '',
          contrasena_correo: '',
          telefono: tel?.telefono ?? '',
          estado_laboral: sit?.estado_laboral ?? '',
          empresa: sit?.empresa ?? '',
          cargo: sit?.cargo ?? '',
          rango_sueldo: sit?.rango_sueldo ?? '',
        });
        alFinalizar?.(true);
        this.sincronizarPais();
      },
      error: (err) => {
        this.cargando.set(false);
        const mensaje = mensajeError(err, 'No fue posible recargar tu perfil desde el servidor.');
        this.error.update((actual) => [actual, mensaje].filter(Boolean).join(' '));
        alFinalizar?.(false);
      },
    });
  }

  guardar(): void {
    const e = this.egresado();
    if (!e) return;

    this.mensajeOk.set(null);
    this.error.set(null);
    this.guardando.set(true);

    this.form.controls.correo.setValue(this.form.controls.correo.value.trim());
    const v = this.form.getRawValue();
    const base = `${API_URL}/egresados/${e.id_egresado}`;
    const peticiones: SolicitudPerfil[] = [];

    const nombres = v.nombres.trim();
    const apellidoPaterno = v.apellido_paterno.trim();
    const apellidoMaterno = v.apellido_materno.trim();
    if (!nombres || !apellidoPaterno || nombres.length > 100 || apellidoPaterno.length > 60 || apellidoMaterno.length > 60) {
      this.error.set('Indica nombres y apellido paterno válidos; revisa también la longitud de los apellidos.');
      this.guardando.set(false);
      return;
    }
    const datosPersonales: { nombres?: string; apellido_paterno?: string; apellido_materno?: string | null; sexo?: string | null } = {};
    if (nombres !== e.nombres) datosPersonales.nombres = nombres;
    if (apellidoPaterno !== e.apellido_paterno) datosPersonales.apellido_paterno = apellidoPaterno;
    if (apellidoMaterno !== (e.apellido_materno ?? '')) datosPersonales.apellido_materno = apellidoMaterno || null;
    if ((v.sexo || null) !== e.sexo) datosPersonales.sexo = v.sexo || null;

    const codigoPais = this.codigoPais(v.pais_nombre);
    if (v.pais_nombre.trim() && !codigoPais) {
      this.error.set('Selecciona un país de la lista.');
      this.guardando.set(false);
      return;
    }
    const ciudad = (v.localidad_otra ? v.ciudad_otra : v.ciudad_residencia).trim();
    const region = v.region_residencia && v.region_residencia !== '__SIN_REGION__' ? v.region_residencia : null;
    const cambioUbicacion =
      (codigoPais ?? '') !== (e.pais_residencia ?? '') ||
      region !== (e.region_residencia ?? null) ||
      ciudad !== (e.ciudad_residencia ?? '') ||
      (v.localidad_otra || v.region_residencia === '__SIN_REGION__') !== e.localidad_pendiente_revision;
    if (cambioUbicacion && !codigoPais) {
      this.error.set('Selecciona el país de residencia antes de la ciudad.');
      this.guardando.set(false);
      return;
    }
    if (cambioUbicacion && (this.cargandoCiudades() || this.cargandoRegiones())) {
      this.error.set('Espera a que terminen de cargar las regiones y ciudades.');
      this.guardando.set(false);
      return;
    }
    if (cambioUbicacion && ciudad && !v.region_residencia) {
      this.error.set('Selecciona una región o indica que no aparece.');
      this.guardando.set(false);
      return;
    }
    if (cambioUbicacion && v.localidad_otra && !ciudad) {
      this.error.set('Escribe el nombre de la otra localidad.');
      this.guardando.set(false);
      return;
    }
    if (cambioUbicacion && ciudad && !v.localidad_otra && !this.ciudadEnCatalogo(ciudad)) {
      this.error.set('Elige una ciudad de la lista o selecciona "Otra localidad".');
      this.guardando.set(false);
      return;
    }
    if (ciudad.length > 100) {
      this.error.set('La localidad no puede superar los 100 caracteres.');
      this.guardando.set(false);
      return;
    }
    if (Object.keys(datosPersonales).length || cambioUbicacion) {
      peticiones.push({
        etiqueta: cambioUbicacion ? 'datos personales y residencia' : 'datos personales',
        solicitud: this.http.patch(`${API_URL}/egresados/me`, {
          ...datosPersonales,
          ...(cambioUbicacion ? {
            pais_residencia: codigoPais,
            region_residencia: region,
            ciudad_residencia: ciudad,
            localidad_otra: v.localidad_otra || v.region_residencia === '__SIN_REGION__',
          } : {}),
        }),
      });
    }

    if (this.correoModificado) {
      if (this.form.controls.correo.invalid) {
        this.error.set('Ingresa un correo válido.');
        this.guardando.set(false);
        return;
      }
      if (!v.contrasena_correo) {
        this.error.set('Ingresa tu contraseña actual para cambiar el correo.');
        this.guardando.set(false);
        return;
      }
      peticiones.push({
        etiqueta: 'correo',
        solicitud: this.auth.cambiarCorreo(v.correo.trim().toLowerCase(), v.contrasena_correo),
      });
    }

    const tel = e.telefonos.find((t) => t.es_principal) ?? e.telefonos[0];
    const telefono = v.telefono.trim();
    if (telefono && telefono !== tel?.telefono) {
      peticiones.push({
        etiqueta: 'teléfono',
        solicitud: tel
          ? this.http.patch(`${base}/telefonos/${tel.id_telefono}`, { telefono })
          : this.http.post(`${base}/telefonos`, { telefono, es_principal: true }),
      });
    }

    const sit = this.situacionActual;
    if (!v.estado_laboral && (sit || v.empresa.trim() || v.cargo.trim() || v.rango_sueldo)) {
      this.error.set('Selecciona el estado laboral antes de guardar sus datos.');
      this.guardando.set(false);
      return;
    }
    const cambioSituacion =
      !!v.estado_laboral && (
        !sit ||
        sit.estado_laboral !== v.estado_laboral ||
        (sit.empresa ?? '') !== v.empresa ||
        (sit.cargo ?? '') !== v.cargo ||
        (sit.rango_sueldo ?? '') !== v.rango_sueldo
      );
    if (cambioSituacion) {
      peticiones.push({
        etiqueta: 'situación laboral',
        solicitud: this.http.post(`${base}/situaciones-laborales`, {
          estado_laboral: v.estado_laboral,
          empresa: v.empresa || undefined,
          cargo: v.cargo || undefined,
          rango_sueldo: v.rango_sueldo || undefined,
        }),
      });
    }

    const guardado$: Observable<ResultadoGuardado[]> = peticiones.length
      ? forkJoin(
          peticiones.map(({ etiqueta, solicitud }) =>
            solicitud.pipe(
              map((): ResultadoGuardado => ({ etiqueta, exito: true })),
              catchError((error: unknown) =>
                of<ResultadoGuardado>({ etiqueta, exito: false, error }),
              ),
            ),
          ),
        )
      : of([]);
    guardado$.subscribe({
      next: (resultados) => {
        const exitosos = resultados.filter(
          (resultado): resultado is Extract<ResultadoGuardado, { exito: true }> => resultado.exito,
        );
        const fallidos = resultados.filter(
          (resultado): resultado is Extract<ResultadoGuardado, { exito: false }> => !resultado.exito,
        );
        if (fallidos.length) {
          const detalle = fallidos
            .map(({ etiqueta, error }) => `${etiqueta}: ${mensajeError(error, 'error desconocido')}`)
            .join(' ');
          this.error.set(`No se pudo guardar ${fallidos.map((resultado) => resultado.etiqueta).join(', ')}. ${detalle}`);
        }
        if (exitosos.length) {
          this.mensajeOk.set(`Se guardaron cambios en: ${exitosos.map((resultado) => resultado.etiqueta).join(', ')}.`);
        } else if (!fallidos.length) {
          this.mensajeOk.set('No había cambios que guardar.');
        }
        this.cargar((recargaExitosa) => {
          if (recargaExitosa) {
            this.mensajeOk.update((actual) =>
              actual ? `${actual} Estado recargado desde el servidor.` : actual,
            );
          } else if (!recargaExitosa) {
            this.error.update((actual) =>
              [actual, 'No fue posible confirmar el estado actualizado del perfil.'].filter(Boolean).join(' '),
            );
          }
          this.guardando.set(false);
        });
      },
    });
  }
}
