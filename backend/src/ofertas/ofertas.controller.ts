import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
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
