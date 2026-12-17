import {
  Controller,
  Get,
  Header,
  ParseBoolPipe,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOperation,
  ApiProduces,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { SoloPersonal } from '../common/decorators/roles.decorator';
import { UsuarioActual, UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { CargaMasivaService, COLUMNAS_CSV } from './carga-masiva.service';
import { ResultadoCargaDto } from './dto/resultado-carga.dto';
import { RegistraduriaService } from './registraduria.service';

@ApiTags('HU-03 · Carga masiva de egresados')
@ApiBearerAuth()
@SoloPersonal()
@Controller('egresados/carga-masiva')
export class CargaMasivaController {
  constructor(
    private readonly cargaMasivaService: CargaMasivaService,
    private readonly registraduria: RegistraduriaService,
  ) {}

  @Post('registraduria/importar')
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Importar CSV de Registraduría sin crear cuentas ni enviar correos' })
  importarRegistraduria(
    @UploadedFile() archivo: Express.Multer.File,
    @UsuarioActual() usuario: UsuarioToken,
  ) {
    return this.registraduria.importar(archivo, usuario);
  }

  @Get('plantilla')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="plantilla_egresados.csv"')
  @ApiProduces('text/csv')
  @ApiOperation({
    summary: 'Descargar la plantilla CSV con el formato definido',
    description: `Columnas (separadas por ";" o ","): ${COLUMNAS_CSV.join(', ')}`,
  })
  plantilla() {
    return this.cargaMasivaService.plantilla();
  }

  @Get('exportar')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="egresados.csv"')
  @ApiProduces('text/csv')
  @ApiOperation({ summary: 'Descargar los egresados registrados en CSV' })
  exportar() {
    return this.cargaMasivaService.exportar();
  }

  @Get('exportar-datos')
  @ApiOperation({ summary: 'Obtener los datos actuales para exportar a Excel' })
  datosExportacion() {
    return this.cargaMasivaService.datosExportacion();
  }

  @Post()
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['archivo'],
      properties: { archivo: { type: 'string', format: 'binary', description: 'Archivo .csv (máx. 5 MB)' } },
    },
  })
  @ApiQuery({
    name: 'simulacion',
    required: false,
    type: Boolean,
    description: 'true = solo valida y reporta errores, sin guardar nada',
  })
  @ApiOperation({
    summary: 'Cargar egresados desde un CSV',
    description:
      'Las filas válidas se guardan; las filas con errores se devuelven en "errores" con su número de fila ' +
      'y el detalle, para que el administrador las corrija y vuelva a subirlas. A cada egresado con correo se le ' +
      'crea la cuenta con una contraseña temporal aleatoria y se le envía por correo.',
  })
  @ApiCreatedResponse({ type: ResultadoCargaDto })
  async cargar(
    @UploadedFile() archivo: Express.Multer.File,
    @UsuarioActual() usuario: UsuarioToken,
    @Query('simulacion', new ParseBoolPipe({ optional: true })) simulacion = false,
  ) {
    if (this.registraduria.esFormato(archivo)) {
      const resultado = await this.registraduria.importar(archivo, usuario, simulacion);
      return {
        simulacion, total_filas: resultado.importados, insertados: resultado.importados,
        con_errores: 0, errores: [], cuentas_creadas: 0, correos_enviados: 0,
      };
    }
    return this.cargaMasivaService.procesar(archivo, usuario, simulacion);
  }
}
