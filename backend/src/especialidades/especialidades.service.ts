import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CarreraDto } from './dto/especialidad.dto';

@Injectable()
export class CarrerasService {
  constructor(private readonly prisma: PrismaService) {}

  listar() {
    return this.prisma.carrera.findMany({ orderBy: { nombre: 'asc' } });
  }

  async crear(dto: CarreraDto) {
    await this.verificarNombreLibre(dto.nombre);
    return this.prisma.carrera.create({ data: { nombre: dto.nombre.trim() } });
  }

  async actualizar(id_carrera: number, dto: CarreraDto) {
    const actual = await this.prisma.carrera.findUnique({ where: { id_carrera } });
    if (!actual) throw new NotFoundException('Carrera no encontrada');
    await this.verificarNombreLibre(dto.nombre, id_carrera);
    return this.prisma.carrera.update({
      where: { id_carrera },
      data: { nombre: dto.nombre.trim() },
    });
  }

  private async verificarNombreLibre(nombre: string, excluirId?: number) {
    const existe = await this.prisma.carrera.findUnique({ where: { nombre: nombre.trim() } });
    if (existe && existe.id_carrera !== excluirId) {
      throw new ConflictException('Ya existe una carrera con ese nombre');
    }
  }
}
