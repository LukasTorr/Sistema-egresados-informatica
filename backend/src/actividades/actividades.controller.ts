import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseBoolPipe,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RolCuenta } from '@prisma/client';
import type { Response } from 'express';
import { Roles, SoloPersonal } from '../common/decorators/roles.decorator';
import { UsuarioActual, UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { ActividadesService } from './actividades.service';
import {
  ActualizarActividadDto,
  AsistenciaConCodigoDto,
  CrearActividadDto,
  InformeCierreDto,
  MarcarAsistenciaDto,
  RegistrarAsistenciaDto,
  SubirArchivoInformeDto,
} from './dto/actividad.dto';

@ApiTags('Actividades, asistencia e informes de cierre')
@ApiBearerAuth()
@Controller('actividades')
export class ActividadesController {
  constructor(private readonly actividadesService: ActividadesService) {}

  // ---- rutas fijas antes de ':id' ----

  @Get('informes')
  @SoloPersonal()
  @ApiOperation({ summary: 'Listar los informes de cierre' })
  listarInformes() {
    return this.actividadesService.listarInformes();
  }

  @Get('informes/archivos/:id_archivo')
  @SoloPersonal()
  @ApiOperation({ summary: 'Descargar el PDF del informe o una evidencia' })
  async descargarArchivo(@Param('id_archivo', ParseIntPipe) id_archivo: number, @Res() res: Response) {
    const { archivo, contenido } = await this.actividadesService.leerArchivo(id_archivo);
    res.setHeader('Content-Type', archivo.mime);
    res.setHeader(
      'Content-Disposition',
      `inline; filename*=UTF-8''${encodeURIComponent(archivo.nombre_original)}`,
    );
    res.send(contenido);
  }

  @Delete('informes/archivos/:id_archivo')
  @SoloPersonal()
  @ApiOperation({ summary: 'Eliminar un archivo del informe' })
  eliminarArchivo(@Param('id_archivo', ParseIntPipe) id_archivo: number) {
    return this.actividadesService.eliminarArchivo(id_archivo);
  }

  @Post('asistencia-codigo')
  @Roles(RolCuenta.EGRESADO)
  @ApiOperation({
    summary: 'El egresado registra su asistencia con el código de una sesión (HU-08)',
    description: 'Válido desde una hora antes del inicio hasta el término de esa sesión.',
  })
  asistenciaConCodigo(@Body() dto: AsistenciaConCodigoDto, @UsuarioActual() usuario: UsuarioToken) {
    return this.actividadesService.registrarAsistenciaConCodigo(dto.codigo, usuario);
  }

  @Get('sesiones/:id')
  @Roles(RolCuenta.EGRESADO)
  @ApiOperation({ summary: 'Ver una sesión sin exponer su código de asistencia' })
  obtenerSesionEgresado(
    @Param('id', ParseIntPipe) id: number,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    return this.actividadesService.obtenerSesionEgresado(id, usuario);
  }

  // ---- actividades ----

  @Post()
  @SoloPersonal()
  @ApiOperation({ summary: 'Crear actividad con una o varias sesiones' })
  crear(@Body() dto: CrearActividadDto, @UsuarioActual() usuario: UsuarioToken) {
    return this.actividadesService.crear(dto, usuario);
  }

  @Get()
  @ApiQuery({ name: 'proximas', required: false, type: Boolean })
  @ApiOperation({
    summary: 'Listar actividades',
    description: 'Para un egresado indica si está inscrito y si asistió; para el personal, inscritos y asistentes.',
  })
  listar(
    @UsuarioActual() usuario: UsuarioToken,
    @Query('proximas', new ParseBoolPipe({ optional: true })) proximas = false,
  ) {
    return this.actividadesService.listar(usuario, proximas);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Detalle de actividad',
    description: 'El egresado recibe solo datos propios y no recibe códigos de asistencia ni información de otros.',
  })
  obtener(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioToken) {
    return this.actividadesService.obtener(id, usuario);
  }

  @Patch(':id')
  @SoloPersonal()
  @ApiOperation({ summary: 'Modificar actividad y sus sesiones' })
  actualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarActividadDto) {
    return this.actividadesService.actualizar(id, dto);
  }

  @Delete(':id')
  @SoloPersonal()
  @ApiOperation({ summary: 'Eliminar actividad (también su asistencia e informe)' })
  eliminar(@Param('id', ParseIntPipe) id: number) {
    return this.actividadesService.eliminar(id);
  }

  // ---- inscripción del egresado ----

  @Post(':id/inscripcion')
  @Roles(RolCuenta.EGRESADO)
  @ApiOperation({ summary: 'El egresado se inscribe en la actividad' })
  inscribirse(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioToken) {
    return this.actividadesService.inscribirse(id, usuario);
  }

  @Delete(':id/inscripcion')
  @Roles(RolCuenta.EGRESADO)
  @ApiOperation({ summary: 'El egresado cancela su inscripción' })
  cancelarInscripcion(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioToken) {
    return this.actividadesService.cancelarInscripcion(id, usuario);
  }

  // ---- asistencia (personal) ----

  @Post(':id/codigo-asistencia')
  @SoloPersonal()
  @ApiOperation({ summary: 'Regenerar el código de la única sesión (compatibilidad)' })
  regenerarCodigo(@Param('id', ParseIntPipe) id: number) {
    return this.actividadesService.regenerarCodigo(id);
  }

  @Post(':id/sesiones/:id_sesion/codigo-asistencia')
  @SoloPersonal()
  @ApiOperation({ summary: 'Generar un nuevo código de asistencia para una sesión' })
  regenerarCodigoSesion(
    @Param('id', ParseIntPipe) id: number,
    @Param('id_sesion', ParseIntPipe) id_sesion: number,
  ) {
    return this.actividadesService.regenerarCodigo(id, id_sesion);
  }

  @Post(':id/asistencias')
  @SoloPersonal()
  @ApiOperation({ summary: 'Registrar asistencia por RUT en la única sesión (compatibilidad)' })
  registrarAsistencia(@Param('id', ParseIntPipe) id: number, @Body() dto: RegistrarAsistenciaDto) {
    return this.actividadesService.registrarAsistencia(id, dto);
  }

  @Post(':id/sesiones/:id_sesion/asistencias')
  @SoloPersonal()
  @ApiOperation({ summary: 'Registrar por RUT la asistencia a una sesión; inscribe a nivel de actividad si hace falta' })
  registrarAsistenciaSesion(
    @Param('id', ParseIntPipe) id: number,
    @Param('id_sesion', ParseIntPipe) id_sesion: number,
    @Body() dto: RegistrarAsistenciaDto,
  ) {
    return this.actividadesService.registrarAsistencia(id, dto, id_sesion);
  }

  @Patch(':id/asistencias/:id_egresado')
  @SoloPersonal()
  @ApiOperation({ summary: 'Marcar si un inscrito asistió o no' })
  marcarAsistencia(
    @Param('id', ParseIntPipe) id: number,
    @Param('id_egresado', ParseIntPipe) id_egresado: number,
    @Body() dto: MarcarAsistenciaDto,
  ) {
    return this.actividadesService.marcarAsistencia(id, id_egresado, dto.asistio);
  }

  @Patch(':id/sesiones/:id_sesion/asistencias/:id_egresado')
  @SoloPersonal()
  @ApiOperation({ summary: 'Marcar asistencia/inasistencia de una persona en una sesión' })
  marcarAsistenciaSesion(
    @Param('id', ParseIntPipe) id: number,
    @Param('id_sesion', ParseIntPipe) id_sesion: number,
    @Param('id_egresado', ParseIntPipe) id_egresado: number,
    @Body() dto: MarcarAsistenciaDto,
  ) {
    return this.actividadesService.marcarAsistencia(id, id_egresado, dto.asistio, id_sesion);
  }

  @Delete(':id/asistencias/:id_egresado')
  @SoloPersonal()
  @ApiOperation({ summary: 'Quitar a un egresado de la actividad' })
  quitarAsistencia(
    @Param('id', ParseIntPipe) id: number,
    @Param('id_egresado', ParseIntPipe) id_egresado: number,
  ) {
    return this.actividadesService.quitarAsistencia(id, id_egresado);
  }

  // ---- informe de cierre ----

  @Put(':id/informe')
  @SoloPersonal()
  @ApiOperation({
    summary: 'Crear o actualizar el informe de cierre',
    description: 'Incluye objetivo, flujo, resultados y observaciones. La asistencia se calcula sola.',
  })
  guardarInforme(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: InformeCierreDto,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    return this.actividadesService.guardarInforme(id, dto, usuario);
  }

  @Get(':id/informe/pdf')
  @SoloPersonal()
  @ApiOperation({
    summary: 'Descargar el informe de cierre en PDF',
    description: 'Con los logos de la universidad. Se puede descargar antes o después de cerrar el informe.',
  })
  async descargarPdf(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    this.enviarPdf(res, await this.actividadesService.generarPdf(id));
  }

  @Post(':id/informe/cerrar')
  @SoloPersonal()
  @ApiOperation({
    summary: 'Cerrar el informe y descargar su PDF',
    description:
      'Congela la asistencia, bloquea la edición del informe y sus anexos y guarda el PDF como anexo del informe.',
  })
  async cerrarInforme(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    this.enviarPdf(res, await this.actividadesService.cerrarInforme(id));
  }

  @Post(':id/informe/reabrir')
  @Roles(RolCuenta.ADMINISTRADOR)
  @ApiOperation({ summary: 'Reabrir un informe cerrado (solo Jefatura de Carrera)' })
  reabrirInforme(@Param('id', ParseIntPipe) id: number) {
    return this.actividadesService.reabrirInforme(id);
  }

  @Post(':id/informe/archivos')
  @SoloPersonal()
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['archivo', 'tipo'],
      properties: {
        archivo: { type: 'string', format: 'binary', description: 'PDF, imagen, CSV o Excel (máx. 10 MB)' },
        tipo: { type: 'string', enum: ['INFORME', 'EVIDENCIA'] },
        descripcion: { type: 'string' },
      },
    },
  })
  @ApiOperation({ summary: 'Subir el PDF del informe o una evidencia' })
  subirArchivo(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() archivo: Express.Multer.File,
    @Body() dto: SubirArchivoInformeDto,
  ) {
    return this.actividadesService.subirArchivo(id, archivo, dto);
  }

  private enviarPdf(res: Response, pdf: { contenido: Buffer; nombre: string }) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${pdf.nombre}"`);
    res.send(pdf.contenido);
  }
}
