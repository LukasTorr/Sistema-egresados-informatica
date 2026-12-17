import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseBoolPipe,
  ParseIntPipe,
  Patch,
  HttpCode,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { RolCuenta } from '@prisma/client';
import { Roles, SoloPersonal } from '../common/decorators/roles.decorator';
import { UsuarioActual, UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { ActualizarEgresadoDto, ActualizarMiPerfilDto } from './dto/actualizar-egresado.dto';
import { AprobarLocalidadDto } from './dto/aprobar-localidad.dto';
import {
  ActualizarCorreoDto,
  ActualizarTelefonoDto,
  CambiarMiCorreoDto,
  CorreoDto,
  TelefonoDto,
} from './dto/contacto.dto';
import { CrearEgresadoDto } from './dto/crear-egresado.dto';
import { FiltroEgresadosDto } from './dto/filtro-egresados.dto';
import { MetricasEgresadosRespuestaDto } from './dto/metricas-egresados.dto';
import { FiltroMetricasEgresadosDto } from './dto/filtro-metricas-egresados.dto';
import {
  ActualizarSituacionLaboralDto,
  SituacionLaboralDto,
} from './dto/situacion-laboral.dto';
import { EgresadosService } from './egresados.service';

@ApiBearerAuth()
@Controller('egresados')
export class EgresadosController {
  constructor(private readonly egresadosService: EgresadosService) {}

  // Rutas fijas: van antes de ':id'

  @Get('accesos-pendientes')
  @SoloPersonal()
  @ApiTags('HU-01 · Registrar egresado')
  @ApiOperation({
    summary: 'Cuántos egresados ya cargados no tienen cuenta o no han ingresado nunca',
    description:
      'sin_cuenta: tienen correo pero no cuenta (se cargaron antes de la contraseña temporal). ' +
      'sin_ingresar: tienen cuenta pero no han cambiado su contraseña temporal. sin_correo: no se les puede enviar.',
  })
  accesosPendientes() {
    return this.egresadosService.accesosPendientes();
  }

  @Post('accesos-pendientes/enviar')
  @HttpCode(200)
  @SoloPersonal()
  @ApiTags('HU-01 · Registrar egresado')
  @ApiQuery({
    name: 'incluir_sin_ingresar',
    required: false,
    type: Boolean,
    description: 'true = también a los que tienen cuenta y no han ingresado (se les genera una contraseña nueva)',
  })
  @ApiOperation({
    summary: 'Enviar la contraseña temporal a todos los egresados pendientes',
    description: 'Devuelve cuántos se enviaron y la lista de los que fallaron con el motivo.',
  })
  enviarAccesosPendientes(
    @UsuarioActual() usuario: UsuarioToken,
    @Query('incluir_sin_ingresar', new ParseBoolPipe({ optional: true })) incluirSinIngresar = false,
  ) {
    return this.egresadosService.enviarAccesosPendientes(usuario, incluirSinIngresar);
  }

  // Perfil propio

  @Get('me')
  @Roles(RolCuenta.EGRESADO)
  @ApiTags('HU-02 · Consultar y actualizar egresados')
  @ApiOperation({
    summary: 'El egresado consulta su propio perfil',
    description:
      'Incluye ultima_actualizacion_situacion_laboral, tomada del último movimiento laboral registrado; ' +
      'si no existe historial laboral, se usa la fecha de registro del perfil.',
  })
  miPerfil(@UsuarioActual() usuario: UsuarioToken) {
    return this.egresadosService.obtener(this.egresadosService.idPropio(usuario));
  }

  @Patch('me')
  @Roles(RolCuenta.EGRESADO)
  @ApiTags('HU-02 · Consultar y actualizar egresados')
  @ApiOperation({
    summary: 'El egresado actualiza sus nombres, apellidos, sexo y residencia',
    description:
      'Para corregir su RUT, fecha de nacimiento o datos académicos, debe contactar a Secretaría o Jefatura. ' +
      'Para correos, teléfonos y situación laboral usa los endpoints /egresados/{id}/... con tu propio id.',
  })
  actualizarMiPerfil(@UsuarioActual() usuario: UsuarioToken, @Body() dto: ActualizarMiPerfilDto) {
    return this.egresadosService.actualizarMiPerfil(usuario, dto);
  }

  @Patch('me/correo')
  @Roles(RolCuenta.EGRESADO)
  @ApiTags('Egresados · Contacto')
  @ApiOperation({ summary: 'Cambiar correo de contacto y acceso con la contraseña actual' })
  cambiarMiCorreo(@UsuarioActual() usuario: UsuarioToken, @Body() dto: CambiarMiCorreoDto) {
    return this.egresadosService.cambiarMiCorreo(usuario, dto);
  }

  // HU-01
  @Post()
  @SoloPersonal()
  @ApiTags('HU-01 · Registrar egresado')
  @ApiOperation({
    summary: 'Registrar egresado con datos personales, de contacto y situación laboral',
    description:
      'Obligatorios: rut, nombres, apellido_paterno, al menos un correo o teléfono, y situacion_laboral.estado_laboral. ' +
      'Si tiene correo, se le crea la cuenta (usuario: su correo o RUT) con una contraseña temporal aleatoria que ' +
      'se le envía por correo; al primer ingreso debe cambiarla. La respuesta trae "acceso" con correo_enviado; ' +
      'si el correo no se pudo enviar incluye contrasena_temporal para entregársela por otro medio.',
  })
  @ApiBadRequestResponse({ description: 'Datos obligatorios faltantes o con formato inválido' })
  crear(@Body() dto: CrearEgresadoDto, @UsuarioActual() usuario: UsuarioToken) {
    return this.egresadosService.crear(dto, usuario);
  }

  // HU-02
  @Get()
  @SoloPersonal()
  @ApiTags('HU-02 · Consultar y actualizar egresados')
  @ApiOperation({ summary: 'Listar y buscar egresados (paginado)' })
  listar(@Query() filtro: FiltroEgresadosDto) {
    return this.egresadosService.listar(filtro);
  }

  @Get('metricas')
  @SoloPersonal()
  @ApiOperation({
    summary: 'Métricas del directorio para el panel de Jefatura, con filtro por cohorte',
    description:
      'Conserva los indicadores base y agrega distribuciones demográficas por carrera, año de titulación y ciudad; ' +
      'situación laboral actual por estado (porcentaje sobre todos los egresados); rangos de sueldo y conteos con/sin ' +
      'dato (sobre egresados con situación actual); contacto registrado, actualización general del perfil en 12 meses; ' +
      'y hasta 12 actividades iniciadas recientes con inscritos, asistentes y respuestas de encuestas PLATAFORMA. ' +
      'anio_titulacion_desde/anio_titulacion_hasta filtran los datos por cohorte; informes de cierre y asistencia promedio ' +
      'se mantienen como indicadores globales. La presencia de contacto no verifica que los datos sigan vigentes.',
  })
  @ApiOkResponse({ type: MetricasEgresadosRespuestaDto })
  metricas(@Query() filtro: FiltroMetricasEgresadosDto) {
    return this.egresadosService.metricas(filtro);
  }

  @Get(':id')
  @ApiTags('HU-02 · Consultar y actualizar egresados')
  @ApiOperation({ summary: 'Ver el detalle completo de un egresado' })
  obtener(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioToken) {
    this.egresadosService.verificarAcceso(usuario, id);
    return this.egresadosService.obtener(id);
  }

  @Patch(':id')
  @SoloPersonal()
  @ApiTags('HU-02 · Consultar y actualizar egresados')
  @ApiOperation({
    summary: 'Modificar datos personales de un egresado',
    description: 'Solo se guardan los campos enviados. Cada cambio queda en el historial (movimiento_perfil).',
  })
  @ApiConflictResponse({ description: 'El RUT nuevo ya pertenece a otro egresado' })
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarEgresadoDto,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    return this.egresadosService.actualizar(id, dto, usuario);
  }

  @Patch(':id/localidad/aprobar')
  @SoloPersonal()
  @ApiOperation({ summary: 'Aprobar localidad pendiente de revisión' })
  aprobarLocalidad(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AprobarLocalidadDto,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    return this.egresadosService.aprobarLocalidad(id, dto, usuario);
  }

  @Get(':id/historial')
  @SoloPersonal()
  @ApiTags('HU-02 · Consultar y actualizar egresados')
  @ApiOperation({ summary: 'Historial de cambios del perfil (quién cambió qué y cuándo)' })
  historial(@Param('id', ParseIntPipe) id: number) {
    return this.egresadosService.historial(id);
  }

  @Post(':id/acceso')
  @HttpCode(200)
  @SoloPersonal()
  @ApiTags('HU-02 · Consultar y actualizar egresados')
  @ApiOperation({
    summary: 'Enviar una nueva contraseña temporal al egresado',
    description:
      'Genera una contraseña temporal aleatoria y se la envía por correo (si no tenía cuenta, se la crea con su ' +
      'correo principal). Al ingresar deberá cambiarla. Si el correo no se pudo enviar, la respuesta incluye ' +
      'contrasena_temporal para entregársela por otro medio.',
  })
  generarAcceso(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioToken) {
    return this.egresadosService.generarAcceso(id, usuario);
  }

  @Post(':id/correos')
  @SoloPersonal()
  @ApiTags('Egresados · Contacto')
  @ApiOperation({ summary: 'Agregar correo' })
  agregarCorreo(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CorreoDto,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    this.egresadosService.verificarAcceso(usuario, id);
    return this.egresadosService.agregarCorreo(id, dto, usuario);
  }

  @Patch(':id/correos/:id_correo')
  @SoloPersonal()
  @ApiTags('Egresados · Contacto')
  @ApiOperation({ summary: 'Modificar correo o marcarlo como principal' })
  actualizarCorreo(
    @Param('id', ParseIntPipe) id: number,
    @Param('id_correo', ParseIntPipe) id_correo: number,
    @Body() dto: ActualizarCorreoDto,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    this.egresadosService.verificarAcceso(usuario, id);
    return this.egresadosService.actualizarCorreo(id, id_correo, dto, usuario);
  }

  @Delete(':id/correos/:id_correo')
  @SoloPersonal()
  @ApiTags('Egresados · Contacto')
  @ApiOperation({ summary: 'Eliminar correo (debe quedar al menos un contacto)' })
  eliminarCorreo(
    @Param('id', ParseIntPipe) id: number,
    @Param('id_correo', ParseIntPipe) id_correo: number,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    this.egresadosService.verificarAcceso(usuario, id);
    return this.egresadosService.eliminarCorreo(id, id_correo, usuario);
  }

  @Post(':id/telefonos')
  @ApiTags('Egresados · Contacto')
  @ApiOperation({ summary: 'Agregar teléfono' })
  agregarTelefono(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: TelefonoDto,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    this.egresadosService.verificarAcceso(usuario, id);
    return this.egresadosService.agregarTelefono(id, dto, usuario);
  }

  @Patch(':id/telefonos/:id_telefono')
  @ApiTags('Egresados · Contacto')
  @ApiOperation({ summary: 'Modificar teléfono o marcarlo como principal' })
  actualizarTelefono(
    @Param('id', ParseIntPipe) id: number,
    @Param('id_telefono', ParseIntPipe) id_telefono: number,
    @Body() dto: ActualizarTelefonoDto,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    this.egresadosService.verificarAcceso(usuario, id);
    return this.egresadosService.actualizarTelefono(id, id_telefono, dto, usuario);
  }

  @Delete(':id/telefonos/:id_telefono')
  @ApiTags('Egresados · Contacto')
  @ApiOperation({ summary: 'Eliminar teléfono (debe quedar al menos un contacto)' })
  eliminarTelefono(
    @Param('id', ParseIntPipe) id: number,
    @Param('id_telefono', ParseIntPipe) id_telefono: number,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    this.egresadosService.verificarAcceso(usuario, id);
    return this.egresadosService.eliminarTelefono(id, id_telefono, usuario);
  }

  @Get(':id/situaciones-laborales')
  @ApiTags('Egresados · Situación laboral')
  @ApiOperation({ summary: 'Historial de situaciones laborales (la actual primero)' })
  listarSituaciones(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioToken) {
    this.egresadosService.verificarAcceso(usuario, id);
    return this.egresadosService.listarSituaciones(id);
  }

  @Post(':id/situaciones-laborales')
  @ApiTags('Egresados · Situación laboral')
  @ApiOperation({
    summary: 'Registrar nueva situación laboral actual',
    description: 'La situación actual anterior pasa al historial (es_actual = false).',
  })
  agregarSituacion(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SituacionLaboralDto,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    this.egresadosService.verificarAcceso(usuario, id);
    return this.egresadosService.agregarSituacion(id, dto, usuario);
  }

  @Patch(':id/situaciones-laborales/:id_situacion')
  @ApiTags('Egresados · Situación laboral')
  @ApiOperation({ summary: 'Corregir una situación laboral existente' })
  actualizarSituacion(
    @Param('id', ParseIntPipe) id: number,
    @Param('id_situacion', ParseIntPipe) id_situacion: number,
    @Body() dto: ActualizarSituacionLaboralDto,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    this.egresadosService.verificarAcceso(usuario, id);
    return this.egresadosService.actualizarSituacion(id, id_situacion, dto, usuario);
  }
}
