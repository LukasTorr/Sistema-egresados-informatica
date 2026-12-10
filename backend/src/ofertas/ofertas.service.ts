import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrigenOferta, Prisma, RolCuenta, TipoDestinoNotificacion } from '@prisma/client';
import { randomUUID } from 'crypto';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { ComunicacionesService } from '../comunicaciones/comunicaciones.service';
import { rangoPagina, respuestaPaginada } from '../common/utils/paginacion.dto';
import { PrismaService } from '../prisma/prisma.service';
import { ActualizarOfertaDto, CrearOfertaDto, FiltroOfertasDto } from './dto/oferta.dto';

const INCLUDE_AUTOR = {
  funcionario: { select: { nombres: true, apellido_paterno: true } },
} as const;

/**
 * Fecha de hoy (según la hora local del servidor) a medianoche UTC, igual que se guardan
 * las columnas DATE. Así una oferta con plazo hoy sigue vigente todo el día.
 */
function hoy(): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

@Injectable()
export class OfertasService {
  private readonly carpeta: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly comunicaciones: ComunicacionesService,
    config: ConfigService,
  ) {
    this.carpeta = resolve(config.get<string>('CARPETA_ARCHIVOS', 'uploads'), 'ofertas');
  }

  // HU-05: publicar
  async crear(dto: CrearOfertaDto, autor: UsuarioToken) {
    this.validarContacto(dto.url_postulacion, dto.correo_contacto);
    this.validarPlazo(dto.fecha_cierre);
    const { notificar, mensaje_notificacion, ...datos } = dto;
    const creada = await this.prisma.oferta_laboral.create({
      data: {
        ...datos,
        origen: dto.origen ?? OrigenOferta.EMPRESA,
        fecha_cierre: new Date(dto.fecha_cierre),
        id_cuenta_autor: autor.sub,
        id_funcionario: autor.id_funcionario,
      },
      include: INCLUDE_AUTOR,
    });
    if (notificar) {
      await this.comunicaciones.publicarNotificacionRecurso(
        {
          titulo: creada.titulo,
          contenido: mensaje_notificacion || creada.descripcion || creada.titulo,
          tipo_destino: TipoDestinoNotificacion.OFERTA,
          id_destino: creada.id_oferta,
        },
        autor,
      );
    }
    return creada;
  }

  // HU-06: el egresado ve solo las vigentes; el personal puede ver todas.
  async listar(filtro: FiltroOfertasDto, usuario: UsuarioToken) {
    const soloVigentes = usuario.rol === RolCuenta.EGRESADO || !filtro.todas;
    const where: Prisma.oferta_laboralWhereInput = {
      tipo: filtro.tipo,
      ...(soloVigentes ? this.filtroVigentes() : {}),
    };
    if (filtro.busqueda?.trim()) {
      const texto = filtro.busqueda.trim();
      where.AND = [
        {
          OR: [
            { titulo: { contains: texto } },
            { empresa: { contains: texto } },
            { requisitos: { contains: texto } },
            { ubicacion: { contains: texto } },
          ],
        },
      ];
    }
    const [total, datos] = await this.prisma.$transaction([
      this.prisma.oferta_laboral.count({ where }),
      this.prisma.oferta_laboral.findMany({
        where,
        include: INCLUDE_AUTOR,
        orderBy: { fecha_publicacion: 'desc' },
        ...rangoPagina(filtro),
      }),
    ]);
    return respuestaPaginada(filtro, total, datos.map((o) => ({ ...o, vigente: this.estaVigente(o) })));
  }

  async obtener(id_oferta: number, usuario: UsuarioToken) {
    const oferta = await this.prisma.oferta_laboral.findUnique({ where: { id_oferta }, include: INCLUDE_AUTOR });
    if (!oferta) throw new NotFoundException('Oferta no encontrada');
    const vigente = this.estaVigente(oferta);
    if (usuario.rol === RolCuenta.EGRESADO && !vigente) {
      throw new NotFoundException('La oferta ya no está disponible');
    }
    return { ...oferta, vigente };
  }

  async actualizar(id_oferta: number, dto: ActualizarOfertaDto) {
    const actual = await this.existeOFalla(id_oferta);
    this.validarContacto(
      dto.url_postulacion ?? actual.url_postulacion ?? undefined,
      dto.correo_contacto ?? actual.correo_contacto ?? undefined,
    );
    if (dto.fecha_cierre) this.validarPlazo(dto.fecha_cierre);
    const { notificar: _notificar, mensaje_notificacion: _mensaje, ...datos } = dto;
    return this.prisma.oferta_laboral.update({
      where: { id_oferta },
      data: { ...datos, fecha_cierre: dto.fecha_cierre ? new Date(dto.fecha_cierre) : undefined },
      include: INCLUDE_AUTOR,
    });
  }

  async eliminar(id_oferta: number) {
    const oferta = await this.existeOFalla(id_oferta);
    await this.prisma.oferta_laboral.delete({ where: { id_oferta } });
    if (oferta.imagen_archivo) await this.eliminarArchivo(oferta.imagen_archivo);
    return { mensaje: 'Oferta eliminada' };
  }

  async subirImagen(id_oferta: number, archivo: Express.Multer.File | undefined) {
    if (!archivo) throw new BadRequestException('Debe adjuntar una imagen en el campo "archivo"');
    if (archivo.size > 5 * 1024 * 1024) throw new BadRequestException('La imagen no puede superar 5 MB');
    const extensiones: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
    };
    const extension = extensiones[archivo.mimetype];
    if (!extension) throw new BadRequestException('La imagen debe ser JPG, PNG o WEBP');
    if (!this.coincideFirmaImagen(archivo.mimetype, archivo.buffer)) {
      throw new BadRequestException('El contenido del archivo no corresponde a una imagen JPG, PNG o WEBP válida');
    }
    const actual = await this.existeOFalla(id_oferta);
    await mkdir(this.carpeta, { recursive: true });
    const nombre = `${randomUUID()}${extension}`;
    await writeFile(join(this.carpeta, nombre), archivo.buffer);
    try {
      await this.prisma.oferta_laboral.update({
        where: { id_oferta },
        data: { imagen_archivo: nombre },
      });
    } catch (error) {
      await this.eliminarArchivo(nombre);
      throw error;
    }
    if (actual.imagen_archivo) await this.eliminarArchivo(actual.imagen_archivo);
    return { imagen_url: `/api/ofertas/${id_oferta}/imagen` };
  }

  async eliminarImagen(id_oferta: number) {
    const oferta = await this.existeOFalla(id_oferta);
    await this.prisma.oferta_laboral.update({
      where: { id_oferta },
      data: { imagen_archivo: null },
    });
    if (oferta.imagen_archivo) await this.eliminarArchivo(oferta.imagen_archivo);
    return { mensaje: 'Imagen eliminada' };
  }

  async leerImagen(id_oferta: number) {
    const oferta = await this.prisma.oferta_laboral.findUnique({ where: { id_oferta } });
    if (!oferta || !this.estaVigente(oferta)) throw new NotFoundException('La oferta ya no está disponible');
    if (!oferta.imagen_archivo) throw new NotFoundException('La oferta no tiene imagen');
    return {
      contenido: await readFile(join(this.carpeta, oferta.imagen_archivo)),
      mime: this.mimeImagen(oferta.imagen_archivo),
    };
  }

  private filtroVigentes(): Prisma.oferta_laboralWhereInput {
    return { activa: true, OR: [{ fecha_cierre: null }, { fecha_cierre: { gte: hoy() } }] };
  }

  private estaVigente(o: { activa: boolean; fecha_cierre: Date | null }) {
    return o.activa && (!o.fecha_cierre || o.fecha_cierre >= hoy());
  }

  // Sin intermediarios: el egresado necesita un enlace o un correo para postular.
  private validarContacto(url?: string, correo?: string) {
    if (!url && !correo) {
      throw new BadRequestException('Indica un enlace de postulación o un correo de contacto');
    }
  }

  private validarPlazo(fecha: string) {
    if (new Date(fecha) < hoy()) {
      throw new BadRequestException('El plazo de postulación no puede ser una fecha pasada');
    }
  }

  private async existeOFalla(id_oferta: number) {
    const oferta = await this.prisma.oferta_laboral.findUnique({ where: { id_oferta } });
    if (!oferta) throw new NotFoundException('Oferta no encontrada');
    return oferta;
  }

  private mimeImagen(nombre: string): string {
    const extension = nombre.slice(nombre.lastIndexOf('.')).toLowerCase();
    return extension === '.png' ? 'image/png' : extension === '.webp' ? 'image/webp' : 'image/jpeg';
  }

  private coincideFirmaImagen(mime: string, buffer: Buffer): boolean {
    if (mime === 'image/jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (mime === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    return (
      mime === 'image/webp' &&
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    );
  }

  private async eliminarArchivo(nombre: string) {
    try {
      await unlink(join(this.carpeta, nombre));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}
