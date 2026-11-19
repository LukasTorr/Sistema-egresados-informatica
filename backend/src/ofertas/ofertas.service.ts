import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OrigenOferta, Prisma, RolCuenta } from '@prisma/client';
import { UsuarioToken } from '../common/decorators/usuario-actual.decorator';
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
  constructor(private readonly prisma: PrismaService) {}

  // HU-05: publicar
  async crear(dto: CrearOfertaDto, autor: UsuarioToken) {
    this.validarContacto(dto.url_postulacion, dto.correo_contacto);
    this.validarPlazo(dto.fecha_cierre);
    return this.prisma.oferta_laboral.create({
      data: {
        ...dto,
        origen: dto.origen ?? OrigenOferta.EMPRESA,
        fecha_cierre: new Date(dto.fecha_cierre),
        id_cuenta_autor: autor.sub,
        id_funcionario: autor.id_funcionario,
      },
      include: INCLUDE_AUTOR,
    });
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
    return this.prisma.oferta_laboral.update({
      where: { id_oferta },
      data: { ...dto, fecha_cierre: dto.fecha_cierre ? new Date(dto.fecha_cierre) : undefined },
      include: INCLUDE_AUTOR,
    });
  }

  async eliminar(id_oferta: number) {
    await this.existeOFalla(id_oferta);
    await this.prisma.oferta_laboral.delete({ where: { id_oferta } });
    return { mensaje: 'Oferta eliminada' };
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
}
