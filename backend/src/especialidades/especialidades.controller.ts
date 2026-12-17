import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RolCuenta } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { CarreraDto } from './dto/especialidad.dto';
import { CarrerasService } from './especialidades.service';

@ApiTags('Carreras')
@ApiBearerAuth()
@Controller('carreras')
export class CarrerasController {
  constructor(private readonly carrerasService: CarrerasService) {}

  @Get()
  @ApiOperation({ summary: 'Listar carreras (cualquier usuario con sesión)' })
  listar() {
    return this.carrerasService.listar();
  }

  @Post()
  @Roles(RolCuenta.ADMINISTRADOR)
  @ApiOperation({ summary: 'Crear carrera (solo ADMINISTRADOR)' })
  crear(@Body() dto: CarreraDto) {
    return this.carrerasService.crear(dto);
  }

  @Patch(':id_carrera')
  @Roles(RolCuenta.ADMINISTRADOR)
  @ApiOperation({ summary: 'Renombrar carrera (solo ADMINISTRADOR)' })
  actualizar(
    @Param('id_carrera', ParseIntPipe) id_carrera: number,
    @Body() dto: CarreraDto,
  ) {
    return this.carrerasService.actualizar(id_carrera, dto);
  }
}
