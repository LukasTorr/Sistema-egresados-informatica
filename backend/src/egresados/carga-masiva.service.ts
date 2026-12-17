import { BadRequestException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { parse } from 'csv-parse/sync';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { normalizarRut } from '../common/validators/rut.validator';
import { PrismaService } from '../prisma/prisma.service';
import { CrearEgresadoDto } from './dto/crear-egresado.dto';
import { AccesoNoEnviadoDto, ErrorFilaDto, ResultadoCargaDto } from './dto/resultado-carga.dto';
import { EgresadosService } from './egresados.service';

export const COLUMNAS_CSV = [
  'rut',
  'nombres',
  'apellido_paterno',
  'apellido_materno',
  'carrera',
  'anio_ingreso',
  'anio_titulacion',
  'pais_residencia',
  'ciudad_residencia',
  'correo',
  'telefono',
  'estado_laboral',
  'empresa',
  'cargo',
  'rango_sueldo',
] as const;

const COLUMNAS_OBLIGATORIAS = ['rut', 'nombres', 'apellido_paterno', 'estado_laboral'];

type FilaCsv = Partial<Record<(typeof COLUMNAS_CSV)[number] | 'anio_egreso' | 'especialidad', string>>;

@Injectable()
export class CargaMasivaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly egresadosService: EgresadosService,
  ) {}

  plantilla(): string {
    const ejemplo = [
      '12.345.678-5',
      'Juan Andrés',
      'Pérez',
      'González',
      'Ingeniería Civil en Computación e Informática',
      '2018',
      '2024',
      'CL',
      'Concepción',
      'juan.perez@gmail.com',
      '+56912345678',
      'EMPLEADO',
      'Empresa SpA',
      'Desarrollador Backend',
      'ENTRE_1M_1_5M',
    ];
    return '﻿' + [COLUMNAS_CSV.join(';'), ejemplo.join(';')].join('\r\n') + '\r\n';
  }

  async exportar(): Promise<string> {
    const { columnas, filas } = await this.datosExportacion();
    const celda = (valor: string | number | boolean | null): string => {
      let texto = valor == null ? '' : String(valor);
      if (/^[\s]*[=+\-@]/.test(texto) || /^[\t\r\n]/.test(texto)) texto = `'${texto}`;
      return `"${texto.replace(/"/g, '""')}"`;
    };
    return '\uFEFF' + [columnas.map(celda).join(';'), ...filas.map((fila) => fila.map(celda).join(';'))].join('\r\n') + '\r\n';
  }

  async datosExportacion(): Promise<{ columnas: string[]; filas: (string | number | boolean | null)[][] }> {
    const egresados = await this.prisma.egresado.findMany({
      orderBy: { id_egresado: 'asc' },
      select: {
        rut: true, nombres: true, apellido_paterno: true, apellido_materno: true, nombre_completo_original: true,
        sexo: true, fecha_nacimiento: true, pais_residencia: true, region_residencia: true, ciudad_residencia: true,
        localidad_pendiente_revision: true, anio_ingreso: true, anio_egreso: true, anio_titulacion: true,
        fecha_titulacion: true, estado_perfil: true, fecha_creacion: true, fecha_actualizacion: true,
        carrera: { select: { nombre: true } },
        correos: { where: { es_principal: true }, select: { correo: true } },
        telefonos: { orderBy: [{ es_principal: 'desc' }, { id_telefono: 'asc' }], select: { telefono: true } },
        situaciones: { where: { es_actual: true }, orderBy: { id_situacion: 'desc' }, take: 1,
          select: { estado_laboral: true, empresa: true, cargo: true, rango_sueldo: true } },
      },
    });
    const columnas = [
      'rut', 'nombres', 'apellido_paterno', 'apellido_materno', 'nombre_completo_original',
      'sexo', 'fecha_nacimiento', 'carrera', 'anio_ingreso', 'anio_egreso', 'anio_titulacion',
      'fecha_titulacion', 'pais_residencia', 'region_residencia', 'ciudad_residencia',
      'localidad_pendiente_revision', 'correo', 'telefonos', 'estado_laboral', 'empresa', 'cargo',
      'rango_sueldo', 'estado_perfil', 'fecha_creacion', 'fecha_actualizacion',
    ];
    const fecha = (valor: Date | null) => valor ? valor.toISOString().slice(0, 10) : '';
    const filas = egresados.map((e) => {
      const actual = e.situaciones[0];
      return [
        e.rut, e.nombres, e.apellido_paterno, e.apellido_materno, e.nombre_completo_original,
        e.sexo, fecha(e.fecha_nacimiento), e.carrera?.nombre, e.anio_ingreso, e.anio_egreso,
        e.anio_titulacion, fecha(e.fecha_titulacion), e.pais_residencia, e.region_residencia,
        e.ciudad_residencia, e.localidad_pendiente_revision, e.correos[0]?.correo,
        e.telefonos.map((telefono) => telefono.telefono).join(' | '), actual?.estado_laboral,
        actual?.empresa, actual?.cargo, actual?.rango_sueldo, e.estado_perfil,
        e.fecha_creacion.toISOString(), e.fecha_actualizacion.toISOString(),
      ].map((valor) => valor ?? null);
    });
    return { columnas, filas };
  }

  async procesar(
    archivo: Express.Multer.File | undefined,
    autor: UsuarioToken,
    simulacion: boolean,
  ): Promise<ResultadoCargaDto> {
    if (!archivo) throw new BadRequestException('Debe adjuntar un archivo CSV en el campo "archivo"');
    if (!/\.csv$/i.test(archivo.originalname)) {
      throw new BadRequestException('El archivo debe tener extensión .csv');
    }

    const filas = this.leerCsv(archivo.buffer);
    const carreras = await this.prisma.carrera.findMany();
    const carreraPorNombre = new Map(
      carreras.map((e) => [this.normalizarTexto(e.nombre), e.id_carrera]),
    );

    const errores: ErrorFilaDto[] = [];
    const rutsEnArchivo = new Map<string, number>();
    const correosEnArchivo = new Map<string, number>();
    let insertados = 0;
    let cuentasCreadas = 0;
    let correosEnviados = 0;
    const accesosNoEnviados: AccesoNoEnviadoDto[] = [];

    for (const [i, fila] of filas.entries()) {
      const numeroFila = i + 2;
      const rut = fila.rut ? normalizarRut(fila.rut) : null;
      const erroresFila: string[] = [];

      const { dto, errores: erroresMapeo } = this.filaADto(fila, carreraPorNombre);
      erroresFila.push(...erroresMapeo);
      const instancia = plainToInstance(CrearEgresadoDto, dto);
      erroresFila.push(...this.aplanarErrores(await validate(instancia)));

      if (rut && rutsEnArchivo.has(rut)) {
        erroresFila.push(`RUT repetido en el archivo (ya aparece en la fila ${rutsEnArchivo.get(rut)})`);
      }
      const correo = instancia.correos?.[0]?.correo;
      if (correo && correosEnArchivo.has(correo)) {
        erroresFila.push(`Correo repetido en el archivo (fila ${correosEnArchivo.get(correo)})`);
      }

      if (!erroresFila.length) {
        erroresFila.push(...(await this.egresadosService.validarRegistro(instancia)));
      }

      if (rut && !rutsEnArchivo.has(rut)) rutsEnArchivo.set(rut, numeroFila);
      if (correo && !correosEnArchivo.has(correo)) correosEnArchivo.set(correo, numeroFila);

      if (erroresFila.length) {
        errores.push({ fila: numeroFila, rut, errores: erroresFila });
        continue;
      }

      if (!simulacion) {
        let acceso;
        try {
          ({ acceso } = await this.prisma.$transaction((tx) =>
            this.egresadosService.crearEnTransaccion(tx, instancia, autor),
          ));
        } catch (e) {
          errores.push({
            fila: numeroFila,
            rut,
            errores: [`No se pudo guardar: ${(e as Error).message.split('\n').pop()}`],
          });
          continue;
        }
        if (acceso) {
          cuentasCreadas++;
          const { correo_enviado } = await this.egresadosService.enviarAcceso(acceso);
          if (correo_enviado) correosEnviados++;
          else accesosNoEnviados.push({ fila: numeroFila, rut: instancia.rut, correo: acceso.correo });
        }
      }
      insertados++;
    }

    return {
      simulacion,
      total_filas: filas.length,
      insertados,
      con_errores: errores.length,
      errores,
      cuentas_creadas: cuentasCreadas,
      correos_enviados: correosEnviados,
      accesos_no_enviados: accesosNoEnviados,
    };
  }

  private leerCsv(buffer: Buffer): FilaCsv[] {
    const texto = buffer.toString('utf8').replace(/^﻿/, '');
    const primeraLinea = texto.split(/\r?\n/, 1)[0] ?? '';
    // Excel en español usa ";"
    const delimitador = primeraLinea.split(';').length > primeraLinea.split(',').length ? ';' : ',';

    let filas: FilaCsv[];
    try {
      filas = parse(texto, {
        delimiter: delimitador,
        columns: (encabezados: string[]) =>
          encabezados.map((h) => this.normalizarTexto(h).replace(/\s+/g, '_')),
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true,
      });
    } catch (e) {
      throw new BadRequestException(`No se pudo leer el CSV: ${(e as Error).message}`);
    }

    if (!filas.length) throw new BadRequestException('El archivo no contiene filas de datos');
    const faltantes = COLUMNAS_OBLIGATORIAS.filter((c) => !(c in filas[0]));
    if (faltantes.length) {
      throw new BadRequestException(
        `Faltan columnas obligatorias: ${faltantes.join(', ')}. ` +
          `Descarga la plantilla en GET /api/egresados/carga-masiva/plantilla`,
      );
    }
    if (!('correo' in filas[0]) && !('telefono' in filas[0])) {
      throw new BadRequestException('El archivo debe tener la columna correo o telefono');
    }
    return filas;
  }

  private filaADto(fila: FilaCsv, carreras: Map<string, number>) {
    const errores: string[] = [];
    const valor = (campo: keyof FilaCsv) => fila[campo]?.trim() || undefined;
    const numero = (campo: keyof FilaCsv) => {
      const v = valor(campo);
      if (v === undefined) return undefined;
      if (!/^\d+$/.test(v)) {
        errores.push(`${campo} debe ser un número entero`);
        return undefined;
      }
      return Number(v);
    };

    let id_carrera: number | undefined;
    const carrera = valor('carrera') ?? valor('especialidad');
    if (carrera) {
      id_carrera = /^\d+$/.test(carrera)
        ? Number(carrera)
        : carreras.get(this.normalizarTexto(carrera));
      if (id_carrera === undefined) {
        errores.push(`La carrera "${carrera}" no existe`);
      }
    }

    const correo = valor('correo');
    const telefono = valor('telefono');
    const dto = {
      rut: valor('rut'),
      nombres: valor('nombres'),
      apellido_paterno: valor('apellido_paterno'),
      apellido_materno: valor('apellido_materno'),
      id_carrera,
      anio_ingreso: numero('anio_ingreso'),
      anio_titulacion: numero('anio_titulacion'),
      anio_egreso: numero('anio_egreso'),
      pais_residencia: valor('pais_residencia'),
      ciudad_residencia: valor('ciudad_residencia'),
      correos: correo ? [{ correo, es_principal: true }] : [],
      telefonos: telefono ? [{ telefono, es_principal: true }] : [],
      situacion_laboral: {
        estado_laboral: valor('estado_laboral')?.toUpperCase(),
        empresa: valor('empresa'),
        cargo: valor('cargo'),
        rango_sueldo: valor('rango_sueldo')?.toUpperCase(),
      },
    };
    return { dto, errores };
  }

  private aplanarErrores(errores: ValidationError[], prefijo = ''): string[] {
    return errores.flatMap((e) => {
      const ruta = prefijo ? `${prefijo}.${e.property}` : e.property;
      const propios = Object.values(e.constraints ?? {});
      return [...propios, ...this.aplanarErrores(e.children ?? [], ruta)];
    });
  }

  private normalizarTexto(texto: string) {
    return texto
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .trim()
      .toLowerCase();
  }
}
