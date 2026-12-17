import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { API_URL, mensajeError } from '../../../core/api';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { SelectorCiudadComponent } from '../../../shared/selector-ciudad/selector-ciudad.component';
import { OPCIONES_SEXO, SelectorComponent } from '../../../shared/selector/selector.component';
import {
  formatearRut,
  rutValidator,
} from '../../../core/validators/rut.validator';

type Situacion =
  | 'empleado'
  | 'independiente'
  | 'buscando'
  | 'estudiando'
  | 'otro';
type Campo =
  | 'nombres'
  | 'apellidoPaterno'
  | 'rut'
  | 'correo'
  | 'telefono'
  | 'anioIngreso'
  | 'anioTitulacion';

interface Acceso {
  correo: string;
  correo_enviado: boolean;
  contrasena_temporal?: string;
}

interface ItemChecklist {
  estado: 'ok' | 'error' | 'pending';
  texto: string;
}

const ESTADOS: Record<Situacion, string> = {
  empleado: 'EMPLEADO',
  independiente: 'INDEPENDIENTE',
  buscando: 'DESEMPLEADO',
  estudiando: 'ESTUDIANDO',
  otro: 'OTRO',
};

const ANIO_ACTUAL = new Date().getFullYear();

@Component({
  selector: 'app-registrar-egresado',
  standalone: true,
  imports: [ReactiveFormsModule, SelectorCiudadComponent, SelectorComponent],
  templateUrl: './registrar-egresado.component.html',
  styleUrl: './registrar-egresado.component.css',
})
export class RegistrarEgresadoComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly http = inject(HttpClient);

  private correosExistentes: string[] = [];

  readonly paises = signal<{ codigo: string; nombre: string }[]>([]);
  readonly regiones = signal<{ codigo: string; nombre: string }[]>([]);
  readonly ciudades = signal<string[]>([]);
  readonly cargandoCiudades = signal(false);

  readonly anios = Array.from(
    { length: ANIO_ACTUAL - 1989 },
    (_, i) => ANIO_ACTUAL - i,
  );
  readonly opcionesSexo = OPCIONES_SEXO;
  readonly opcionesAnios = this.anios.map((anio) => ({ valor: String(anio), etiqueta: String(anio) }));
  readonly opcionesPaises = computed(() => this.paises().map((pais) => ({ valor: pais.codigo, etiqueta: pais.nombre })));
  readonly opcionesRegiones = computed(() => this.regiones().map((region) => ({ valor: region.codigo, etiqueta: region.nombre })));

  readonly carreras = inject(CatalogosService).carreras;
  readonly opcionesCarreras = computed(() => this.carreras().map((carrera) => ({ valor: String(carrera.id_carrera), etiqueta: carrera.nombre })));
  readonly errorServidor = signal<string | null>(null);

  readonly situaciones: { valor: Situacion; etiqueta: string }[] = [
    { valor: 'empleado', etiqueta: 'Empleado/a' },
    { valor: 'independiente', etiqueta: 'Independiente' },
    { valor: 'buscando', etiqueta: 'Buscando empleo' },
    { valor: 'estudiando', etiqueta: 'Estudiando' },
    { valor: 'otro', etiqueta: 'Otro' },
  ];

  readonly guardando = signal(false);
  readonly mensajeOk = signal<string | null>(null);
  readonly intentoFallido = signal(false);

  readonly form = this.fb.nonNullable.group({
    nombres: ['', Validators.required],
    apellidoPaterno: ['', Validators.required],
    apellidoMaterno: [''],
    rut: ['', [Validators.required, rutValidator()]],
    fechaNacimiento: [''],
    sexo: [''],
    correo: [
      '',
      [Validators.required, Validators.email, this.correoDuplicadoValidator()],
    ],
    telefono: ['', Validators.required],
    pais_residencia: [''],
    region_residencia: [''],
    ciudad_residencia: [''],
    localidad_otra: [false],
    anioIngreso: ['', Validators.required],
    anioTitulacion: ['', Validators.required],
    fechaTitulacion: [''],
    area: [''],
    situacion: ['empleado' as Situacion, Validators.required],
    empresa: [''],
    cargo: [''],
  });

  constructor() {
    this.http.get<{ codigo: string; nombre: string }[]>(`${API_URL}/ubicaciones/paises`).subscribe({
      next: (paises) => this.paises.set(paises),
      error: (err) => this.errorServidor.set(mensajeError(err, 'No fue posible cargar los países.')),
    });
  }

  cambiarPais(): void {
    const pais = this.form.controls.pais_residencia.value;
    this.form.patchValue({ region_residencia: '', ciudad_residencia: '', localidad_otra: false });
    this.regiones.set([]);
    if (pais) {
      this.http.get<{ codigo: string; nombre: string }[]>(`${API_URL}/ubicaciones/regiones`, { params: { pais } }).subscribe({
        next: (regiones) => {
          if (this.form.controls.pais_residencia.value === pais) this.regiones.set(regiones);
        },
        error: (err) => {
          if (this.form.controls.pais_residencia.value === pais) this.errorServidor.set(mensajeError(err, 'No fue posible cargar las regiones.'));
        },
      });
    }
    this.cargarCiudades(pais);
  }

  cambiarRegion(): void {
    this.form.patchValue({ ciudad_residencia: '', localidad_otra: false });
    this.cargarCiudades(this.form.controls.pais_residencia.value);
  }

  private cargarCiudades(pais: string): void {
    this.ciudades.set([]);
    if (!pais) {
      this.cargandoCiudades.set(false);
      return;
    }
    this.cargandoCiudades.set(true);
    const region = this.form.controls.region_residencia.value;
    this.http.get<string[]>(`${API_URL}/ubicaciones/ciudades`, { params: { pais, ...(region ? { region } : {}) } }).subscribe({
      next: (ciudades) => {
        if (this.form.controls.pais_residencia.value !== pais || this.form.controls.region_residencia.value !== region) return;
        this.ciudades.set(ciudades);
        this.cargandoCiudades.set(false);
      },
      error: (err) => {
        if (this.form.controls.pais_residencia.value !== pais || this.form.controls.region_residencia.value !== region) return;
        this.cargandoCiudades.set(false);
        this.errorServidor.set(mensajeError(err, 'No fue posible cargar las ciudades.'));
      },
    });
  }

  
  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  readonly checklist = computed<ItemChecklist[]>(() => {
    this.valores();
    const c = this.form.controls;

    const datosCompletos =
      c.nombres.valid &&
      c.apellidoPaterno.valid &&
      c.correo.valid &&
      c.telefono.valid &&
      c.situacion.valid;

    const rutVacio = !c.rut.value.trim();
    const rutItem: ItemChecklist = c.rut.valid
      ? { estado: 'ok', texto: 'RUT con formato y dígito verificador válido' }
      : rutVacio
        ? { estado: 'pending', texto: 'RUT pendiente' }
        : {
            estado: 'error',
            texto: 'RUT con formato o dígito verificador inválido',
          };

    const correoVacio = !c.correo.value.trim();
    const duplicado = !!c.correo.errors?.['duplicado'];
    const correoItem: ItemChecklist = duplicado
      ? { estado: 'error', texto: 'Correo ya registrado' }
      : correoVacio
        ? { estado: 'pending', texto: 'Correo pendiente' }
        : { estado: 'ok', texto: 'Correo ingresado' };

    const telefonoItem: ItemChecklist = c.telefono.value.trim()
      ? { estado: 'ok', texto: 'Teléfono ingresado' }
      : { estado: 'pending', texto: 'Teléfono pendiente' };

    return [
      {
        estado: datosCompletos ? 'ok' : 'pending',
        texto: 'Nombre, contacto y situación laboral completos',
      },
      rutItem,
      correoItem,
      telefonoItem,
    ];
  });

  private correoDuplicadoValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const valor = String(control.value ?? '')
        .trim()
        .toLowerCase();
      return valor && this.correosExistentes.includes(valor)
        ? { duplicado: true }
        : null;
    };
  }

  invalido(campo: Campo): boolean {
    const c = this.form.controls[campo];
    return c.touched && c.invalid;
  }

  get correoDuplicado(): boolean {
    const c = this.form.controls.correo;
    return !!c.errors?.['duplicado'] && (c.touched || c.dirty);
  }

  get rutValido(): boolean {
    const c = this.form.controls.rut;
    return c.valid && !!c.value;
  }

  get muestraEmpresa(): boolean {
    const s = this.form.controls.situacion.value;
    return s === 'empleado' || s === 'independiente';
  }

  onRutInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.form.controls.rut.setValue(formatearRut(input.value));
  }

  seleccionarSituacion(valor: Situacion): void {
    this.form.controls.situacion.setValue(valor);
  }

  cancelar(): void {
    this.router.navigate(['..'], { relativeTo: this.route });
  }

  guardar(): void {
    this.mensajeOk.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.intentoFallido.set(true);
      return;
    }

    this.intentoFallido.set(false);
    this.guardando.set(true);

    this.errorServidor.set(null);
    const v = this.form.getRawValue();
    if (v.localidad_otra && !v.ciudad_residencia.trim()) {
      this.errorServidor.set('Escribe el nombre de la otra localidad.');
      this.guardando.set(false);
      return;
    }
    const correo = v.correo.trim().toLowerCase();
    const conEmpresa = this.muestraEmpresa;

    const body = {
      rut: v.rut,
      nombres: v.nombres.trim(),
      apellido_paterno: v.apellidoPaterno.trim(),
      apellido_materno: v.apellidoMaterno.trim() || undefined,
      sexo: v.sexo || undefined,
      fecha_nacimiento: v.fechaNacimiento || undefined,
      id_carrera: v.area ? Number(v.area) : undefined,
      pais_residencia: v.pais_residencia || undefined,
      region_residencia: v.region_residencia || undefined,
      ciudad_residencia: v.ciudad_residencia.trim() || undefined,
      localidad_otra: v.localidad_otra,
      anio_ingreso: Number(v.anioIngreso),
      anio_titulacion: Number(v.anioTitulacion),
      fecha_titulacion: v.fechaTitulacion || undefined,
      correos: [{ correo, tipo: 'PERSONAL', es_principal: true }],
      telefonos: [{ telefono: v.telefono.replace(/[^+0-9 ]/g, '').trim(), tipo: 'MOVIL', es_principal: true }],
      situacion_laboral: {
        estado_laboral: ESTADOS[v.situacion],
        empresa: conEmpresa ? v.empresa || undefined : undefined,
        cargo: conEmpresa ? v.cargo || undefined : undefined,
      },
    };

    this.http.post<{ acceso: Acceso | null }>(`${API_URL}/egresados`, body).subscribe({
      next: ({ acceso }) => {
        this.correosExistentes.push(correo);
        this.guardando.set(false);
        this.mensajeOk.set(
          !acceso
            ? 'Egresado registrado.'
            : acceso.correo_enviado
              ? `Egresado registrado. Le enviamos a ${acceso.correo} su contraseña temporal; al ingresar deberá cambiarla.`
              : `Egresado registrado, pero no se pudo enviar el correo a ${acceso.correo}. ` +
                `Entrégale esta contraseña temporal: ${acceso.contrasena_temporal} (usuario: su RUT o correo).`,
        );
        this.form.reset();
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorServidor.set(mensajeError(err, 'No fue posible registrar al egresado.'));
      },
    });
  }
}
