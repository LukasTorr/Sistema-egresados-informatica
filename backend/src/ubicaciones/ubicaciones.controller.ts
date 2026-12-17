import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UbicacionesService } from './ubicaciones.service';

@ApiTags('Ubicaciones')
@ApiBearerAuth()
@Controller('ubicaciones')
export class UbicacionesController {
  constructor(private readonly ubicaciones: UbicacionesService) {}

  @Get('paises')
  @ApiOperation({ summary: 'Listar países (código ISO y nombre en español)' })
  paises() {
    return this.ubicaciones.listarPaises();
  }

  @Get('regiones')
  @ApiOperation({ summary: 'Listar regiones, estados o provincias de un país (?pais=CL)' })
  regiones(@Query('pais') pais = '') {
    if (!this.ubicaciones.paisValido(pais.toUpperCase())) {
      throw new BadRequestException('Selecciona un país válido');
    }
    return this.ubicaciones.listarRegiones(pais);
  }

  @Get('ciudades')
  @ApiOperation({ summary: 'Listar ciudades de un país, opcionalmente filtradas por región' })
  ciudades(@Query('pais') pais = '', @Query('region') region?: string) {
    if (!this.ubicaciones.paisValido(pais.toUpperCase())) {
      throw new BadRequestException('Selecciona un país válido');
    }
    if (region && !this.ubicaciones.regionValida(pais, region)) {
      throw new BadRequestException('La región no corresponde al país seleccionado');
    }
    return this.ubicaciones.listarCiudades(pais, region);
  }
}
