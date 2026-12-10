import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RolCuenta } from '@prisma/client';
import { Roles, SoloPersonal } from '../common/decorators/roles.decorator';
import { UsuarioActual, UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { PaginacionDto } from '../common/utils/paginacion.dto';
import { ComunicacionesService } from './comunicaciones.service';
import { CrearComunicacionDto } from './dto/crear-comunicacion.dto';
import { MarcarNotificacionesDto } from './dto/marcar-notificaciones.dto';

@ApiTags('HU-04 · Comunicaciones a egresados')
@ApiBearerAuth()
@Controller('comunicaciones')
export class ComunicacionesController {
  constructor(private readonly comunicacionesService: ComunicacionesService) {}

  @Post()
  @SoloPersonal()
  @ApiOperation({
    summary: 'Publicar una comunicación del departamento',
    description:
      'Queda disponible de inmediato para los egresados destinatarios. Se registra la fecha de publicación, ' +
      'quién la publicó y cuántos egresados la reciben.',
  })
  publicar(@Body() dto: CrearComunicacionDto, @UsuarioActual() usuario: UsuarioToken) {
    return this.comunicacionesService.publicar(dto, usuario);
  }

  @Get()
  @SoloPersonal()
  @ApiOperation({ summary: 'Registro de todas las comunicaciones publicadas' })
  listar(@Query() paginacion: PaginacionDto) {
    return this.comunicacionesService.listar(paginacion);
  }

  @Get('canales')
  @SoloPersonal()
  @ApiOperation({ summary: 'Indica si el envío por correo está configurado en el servidor' })
  canales() {
    return { correo_habilitado: this.comunicacionesService.correoHabilitado };
  }

  @Get('mis-comunicaciones')
  @Roles(RolCuenta.EGRESADO)
  @ApiOperation({ summary: 'El egresado ve las comunicaciones dirigidas a él' })
  misComunicaciones(@UsuarioActual() usuario: UsuarioToken, @Query() paginacion: PaginacionDto) {
    return this.comunicacionesService.misComunicaciones(usuario, paginacion);
  }

  @Get('notificaciones')
  @Roles(RolCuenta.EGRESADO)
  @ApiOperation({ summary: 'Listar notificaciones persistentes del egresado autenticado' })
  misNotificaciones(@UsuarioActual() usuario: UsuarioToken, @Query() paginacion: PaginacionDto) {
    return this.comunicacionesService.misNotificaciones(usuario, paginacion);
  }

  @Patch('notificaciones/leidas')
  @Roles(RolCuenta.EGRESADO)
  @ApiOperation({ summary: 'Marcar las notificaciones visibles como leídas' })
  marcarVisiblesLeidas(@Body() dto: MarcarNotificacionesDto, @UsuarioActual() usuario: UsuarioToken) {
    return this.comunicacionesService.marcarNotificacionesLeidas(usuario, dto.ids_notificacion);
  }

  @Patch('notificaciones/leidas/todas')
  @Roles(RolCuenta.EGRESADO)
  @ApiOperation({ summary: 'Marcar todas las notificaciones como leídas' })
  marcarTodasLeidas(@UsuarioActual() usuario: UsuarioToken) {
    return this.comunicacionesService.marcarNotificacionesLeidas(usuario);
  }

  @Patch('notificaciones/:id/leida')
  @Roles(RolCuenta.EGRESADO)
  @ApiOperation({ summary: 'Marcar una notificación como leída' })
  marcarLeida(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioToken) {
    return this.comunicacionesService.marcarNotificacionLeida(id, usuario);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Ver una comunicación' })
  obtener(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioToken) {
    return this.comunicacionesService.obtener(id, usuario);
  }
}
