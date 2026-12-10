import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RolCuenta } from '@prisma/client';
import { Roles, SoloPersonal } from '../common/decorators/roles.decorator';
import { UsuarioActual, UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { ActualizarEncuestaDto, CrearEncuestaDto, ResponderEncuestaDto } from './dto/encuesta.dto';
import { EncuestasService } from './encuestas.service';

@ApiTags('Encuestas (plataforma o Google Forms)')
@ApiBearerAuth()
@Controller('encuestas')
export class EncuestasController {
  constructor(private readonly encuestasService: EncuestasService) {}

  @Post()
  @SoloPersonal()
  @ApiOperation({
    summary: 'Crear encuesta',
    description:
      'Modalidad PLATAFORMA: con preguntas que se responden en el sistema. Modalidad FORMS: con un enlace a ' +
      'Google Forms. Puede asociarse a una actividad, por ejemplo el encuentro anual de egresados.',
  })
  crear(@Body() dto: CrearEncuestaDto, @UsuarioActual() usuario: UsuarioToken) {
    return this.encuestasService.crear(dto, usuario);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar encuestas (el egresado ve solo las vigentes y si ya respondió)',
    description:
      'Las encuestas PLATAFORMA asociadas a una actividad solo se habilitan cuando termina; las encuestas FORMS ' +
      'mantienen su disponibilidad según su estado y fecha de cierre.',
  })
  listar(@UsuarioActual() usuario: UsuarioToken) {
    return this.encuestasService.listar(usuario);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Ver una encuesta con sus preguntas',
    description: 'Un egresado no puede abrir una encuesta PLATAFORMA asociada antes del término de la actividad.',
  })
  obtener(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioToken) {
    return this.encuestasService.obtener(id, usuario);
  }

  @Get(':id/resultados')
  @SoloPersonal()
  @ApiOperation({ summary: 'Resultados agregados de una encuesta de la plataforma' })
  resultados(@Param('id', ParseIntPipe) id: number) {
    return this.encuestasService.resultados(id);
  }

  @Patch(':id')
  @SoloPersonal()
  @ApiOperation({ summary: 'Abrir o cerrar una encuesta, cambiar su fecha de cierre o el enlace' })
  actualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarEncuestaDto) {
    return this.encuestasService.actualizar(id, dto);
  }

  @Delete(':id')
  @SoloPersonal()
  @ApiOperation({ summary: 'Eliminar encuesta y sus respuestas' })
  eliminar(@Param('id', ParseIntPipe) id: number) {
    return this.encuestasService.eliminar(id);
  }

  @Post(':id/respuestas')
  @Roles(RolCuenta.EGRESADO)
  @ApiOperation({
    summary: 'El egresado responde una encuesta de la plataforma (una sola vez)',
    description: 'Las encuestas PLATAFORMA asociadas solo admiten respuesta después del término de la actividad.',
  })
  responder(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResponderEncuestaDto,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    return this.encuestasService.responder(id, dto, usuario);
  }
}
