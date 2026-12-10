import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { SoloPersonal } from '../common/decorators/roles.decorator';
import { UsuarioActual, UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { ActualizarOfertaDto, CrearOfertaDto, FiltroOfertasDto } from './dto/oferta.dto';
import { OfertasService } from './ofertas.service';

@ApiTags('Ofertas laborales y de práctica (HU-05, HU-06)')
@ApiBearerAuth()
@Controller('ofertas')
export class OfertasController {
  constructor(private readonly ofertasService: OfertasService) {}

  @Post()
  @SoloPersonal()
  @ApiOperation({ summary: 'Publicar una oferta (empresa, requisitos y plazo obligatorios)' })
  crear(@Body() dto: CrearOfertaDto, @UsuarioActual() usuario: UsuarioToken) {
    return this.ofertasService.crear(dto, usuario);
  }

  @Post(':id/imagen')
  @SoloPersonal()
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { archivo: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Subir o reemplazar el afiche de una oferta (máximo 5 MB)' })
  subirImagen(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() archivo: Express.Multer.File | undefined,
  ) {
    return this.ofertasService.subirImagen(id, archivo);
  }

  @Delete(':id/imagen')
  @SoloPersonal()
  @ApiOperation({ summary: 'Eliminar el afiche de una oferta' })
  eliminarImagen(@Param('id', ParseIntPipe) id: number) {
    return this.ofertasService.eliminarImagen(id);
  }

  @Get(':id/imagen')
  @Public()
  @ApiOperation({ summary: 'Ver el afiche de una oferta vigente' })
  async leerImagen(
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
  ) {
    const imagen = await this.ofertasService.leerImagen(id);
    res.setHeader('Content-Type', imagen.mime);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(imagen.contenido);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar ofertas',
    description: 'El egresado ve solo las vigentes. El personal puede pedir todas con ?todas=true.',
  })
  listar(@Query() filtro: FiltroOfertasDto, @UsuarioActual() usuario: UsuarioToken) {
    return this.ofertasService.listar(filtro, usuario);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Ver una oferta' })
  obtener(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioToken) {
    return this.ofertasService.obtener(id, usuario);
  }

  @Patch(':id')
  @SoloPersonal()
  @ApiOperation({ summary: 'Modificar, cerrar o reabrir una oferta' })
  actualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: ActualizarOfertaDto) {
    return this.ofertasService.actualizar(id, dto);
  }

  @Delete(':id')
  @SoloPersonal()
  @ApiOperation({ summary: 'Eliminar una oferta' })
  eliminar(@Param('id', ParseIntPipe) id: number) {
    return this.ofertasService.eliminar(id);
  }
}
