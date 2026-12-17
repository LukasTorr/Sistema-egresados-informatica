import { BadRequestException, Injectable } from '@nestjs/common';
import { EstadoPerfil, Prisma, Sexo } from '@prisma/client';
import { isEmail, isISO8601 } from 'class-validator';
import { parse } from 'csv-parse/sync';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { esRutValido, normalizarRut } from '../common/validators/rut.validator';
import { PrismaService } from '../prisma/prisma.service';

type Fila = Record<string, string>;
const COLUMNAS = [
  'RUT', 'NOMBRE_COMPLETO', 'EMAIL', 'TELEFONO', 'ANO_INGRESO',
  'ANO_TITULACION', 'FECHA_TITULACION', 'NOMBRE_TITULO', 'SEXO', 'FECHA_NACIMIENTO',
];

function fechaValida(fecha: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha) && isISO8601(fecha, { strict: true });
}

function fechasPosibles(fecha: string): string[] {
  const partes = /^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/.exec(fecha);
  if (!partes) return [];
  const anios = partes[3].length === 4 ? [partes[3]] : [`19${partes[3]}`, `20${partes[3]}`];
  return anios
    .map((anio) => `${anio}-${partes[2]}-${partes[1]}`)
    .filter(fechaValida);
}

function fechaNacimiento(fecha: string): string | undefined {
  const partes = /^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/.exec(fecha);
  if (!partes) return undefined;
  const anio = partes[3].length === 4 ? partes[3] : `${Number(partes[3]) >= 70 ? '19' : '20'}${partes[3]}`;
  const resultado = `${anio}-${partes[2]}-${partes[1]}`;
  return fechaValida(resultado) ? resultado : undefined;
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
}

@Injectable()
export class RegistraduriaService {
  constructor(private readonly prisma: PrismaService) {}

  esFormato(archivo: Express.Multer.File | undefined): boolean {
    if (!archivo) throw new BadRequestException('Selecciona un archivo CSV');
    const texto = archivo.buffer.toString('utf8').replace(/^\uFEFF/, '');
    const primera = texto.split(/\r?\n/, 1)[0] ?? '';
    try {
      const [encabezados] = parse(primera, {
        delimiter: primera.split(';').length > primera.split(',').length ? ';' : ',',
        trim: true,
      }) as string[][];
      return encabezados?.some((columna) => columna.toUpperCase() === 'NOMBRE_COMPLETO') ?? false;
    } catch (error) {
      throw new BadRequestException(`No se pudo leer el encabezado del CSV: ${error instanceof Error ? error.message : 'formato inválido'}`);
    }
  }

  private leer(archivo: Express.Multer.File | undefined): Fila[] {
    if (!archivo || !/\.csv$/i.test(archivo.originalname)) {
      throw new BadRequestException('Selecciona un archivo CSV de Registraduría');
    }
    let texto: string;
    try {
      texto = new TextDecoder('utf-8', { fatal: true }).decode(archivo.buffer).replace(/^\uFEFF/, '');
    } catch {
      throw new BadRequestException('El CSV debe estar codificado en UTF-8');
    }
    const primera = texto.split(/\r?\n/, 1)[0] ?? '';
    let filas: Fila[];
    try {
      filas = parse(texto, {
        delimiter: primera.split(';').length > primera.split(',').length ? ';' : ',',
        columns: (encabezados: string[]) => {
          const nombres = encabezados.map((x) => x.trim().toUpperCase());
          if (new Set(nombres).size !== nombres.length) throw new Error('Hay columnas duplicadas');
          const faltantes = COLUMNAS.filter((x) => !nombres.includes(x));
          if (faltantes.length) throw new Error(`Faltan columnas: ${faltantes.join(', ')}`);
          return nombres;
        },
        trim: true,
        skip_empty_lines: true,
      });
    } catch (error) {
      throw new BadRequestException(`No se pudo leer el CSV: ${error instanceof Error ? error.message : 'formato inválido'}`);
    }
    if (!filas.length) throw new BadRequestException('El archivo no contiene registros');
    return filas;
  }

  async importar(archivo: Express.Multer.File | undefined, autor: UsuarioToken, simulacion = false) {
    const filas = this.leer(archivo);
    const carreras = await this.prisma.carrera.findMany();
    const carrerasPorTitulo = new Map([
      ['INGENIERO CIVIL EN COMPUTACION E INFORMATICA', 'INGENIERIA CIVIL EN COMPUTACION E INFORMATICA'],
      ['INGENIERA CIVIL EN COMPUTACION E INFORMATICA', 'INGENIERIA CIVIL EN COMPUTACION E INFORMATICA'],
      ['INGENIERIA CIVIL EN COMPUTACION E INFORMATICA', 'INGENIERIA CIVIL EN COMPUTACION E INFORMATICA'],
      ['INGENIERO EN CIENCIA DE DATOS', 'INGENIERIA EN CIENCIA DE DATOS'],
      ['INGENIERA EN CIENCIA DE DATOS', 'INGENIERIA EN CIENCIA DE DATOS'],
      ['INGENIERIA EN CIENCIA DE DATOS', 'INGENIERIA EN CIENCIA DE DATOS'],
    ]);
    const ruts = new Set<string>();
    const correos = new Set<string>();
    const errores: string[] = [];
    const datos = filas.map((fila, i) => {
      const n = i + 2;
      const rut = normalizarRut(fila.RUT ?? '');
      const correo = (fila.EMAIL ?? '').trim().toLowerCase();
      const telefono = (fila.TELEFONO ?? '').replace(/[^\d+]/g, '');
      const ingreso = Number(fila.ANO_INGRESO);
      const titulacion = Number(fila.ANO_TITULACION);
      const fechaTitulo = fechasPosibles(fila.FECHA_TITULACION ?? '').find((f) => Number(f.slice(0, 4)) === titulacion);
      const partes = (fila.NOMBRE_COMPLETO ?? '').trim().split(/\s+/).filter(Boolean);
      const paterno = partes[0] ?? '';
      const materno = partes[1] ?? '';
      const nombres = partes.slice(2).join(' ');
      const nacimiento = fechaNacimiento(fila.FECHA_NACIMIENTO ?? '');
      const nombreCarrera = carrerasPorTitulo.get(normalizar(fila.NOMBRE_TITULO ?? ''));
      const carrera = carreras.find((c) => normalizar(c.nombre) === nombreCarrera);
      const erroresFila: string[] = [];
      if (!esRutValido(rut) || ruts.has(rut)) erroresFila.push('RUT inválido o repetido');
      if (!nombres || nombres.length > 100 || !paterno || paterno.length > 60 || !materno || materno.length > 60) {
        erroresFila.push('revisar nombres y apellidos');
      }
      if (!fila.NOMBRE_COMPLETO || fila.NOMBRE_COMPLETO.length > 255) erroresFila.push('nombre original inválido');
      if (!isEmail(correo) || correo.length > 150 || correos.has(correo)) erroresFila.push('correo inválido o repetido');
      if (!/^\+?\d{8,15}$/.test(telefono)) erroresFila.push('teléfono inválido');
      if (!Number.isInteger(ingreso) || ingreso < 1950 || !Number.isInteger(titulacion) ||
          titulacion < ingreso || titulacion > new Date().getFullYear() + 1 || !fechaTitulo) {
        erroresFila.push('años o fecha de titulación inválidos');
      }
      if (!nacimiento || Number(nacimiento.slice(0, 4)) >= ingreso || nacimiento > new Date().toISOString().slice(0, 10)) {
        erroresFila.push('fecha de nacimiento inválida o posterior al año de ingreso');
      }
      const sexo = fila.SEXO === '1' ? Sexo.HOMBRE : fila.SEXO === '2' ? Sexo.MUJER : null;
      if (!sexo) erroresFila.push('sexo inválido');
      if (!carrera) {
        erroresFila.push('título sin carrera configurada');
      }
      if (erroresFila.length) errores.push(`Fila ${n}: ${erroresFila.join(', ')}`);
      ruts.add(rut);
      correos.add(correo);
      if (!sexo || !carrera || !fechaTitulo || !nacimiento) return null;
      return { rut, correo, telefono, nombres, paterno, materno, ingreso, titulacion, fechaTitulo,
        nacimiento, sexo, id_carrera: carrera.id_carrera, original: fila.NOMBRE_COMPLETO };
    });
    if (errores.length) throw new BadRequestException(errores);
    const validos = datos.filter((x): x is NonNullable<typeof x> => x !== null);
    await this.prisma.$transaction(async (tx) => {
      const existentes = await tx.egresado.findMany({
        where: { OR: [{ rut: { in: [...ruts] } }, { correos: { some: { correo: { in: [...correos] } } } }] },
        select: { id_egresado: true },
        take: 1,
      });
      if (existentes.length) throw new BadRequestException('Ya existe algún RUT o correo del archivo; no se importó ninguna fila');
      if (simulacion) return;
      for (const d of validos) {
        const egresado = await tx.egresado.create({
          data: {
            rut: d.rut, nombres: d.nombres, apellido_paterno: d.paterno, apellido_materno: d.materno,
            nombre_completo_original: d.original, id_carrera: d.id_carrera, sexo: d.sexo,
            fecha_nacimiento: new Date(`${d.nacimiento}T00:00:00.000Z`),
            anio_ingreso: d.ingreso, anio_titulacion: d.titulacion,
            fecha_titulacion: new Date(`${d.fechaTitulo}T00:00:00.000Z`),
            estado_perfil: EstadoPerfil.ACTIVO,
            correos: { create: [{ correo: d.correo, es_principal: true }] },
            telefonos: { create: [{ telefono: d.telefono, es_principal: true }] },
          },
        });
        await tx.movimiento_perfil.create({
          data: { id_egresado: egresado.id_egresado, id_cuenta_autor: autor.sub,
            campo: 'registro', valor_nuevo: 'Importación de Registraduría, sin cuenta ni correo enviado' },
        });
      }
    }, { timeout: 60000, isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return { importados: validos.length, cuentas_creadas: 0, correos_enviados: 0 };
  }
}
