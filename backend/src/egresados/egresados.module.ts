import { Module } from '@nestjs/common';
import { CargaMasivaController } from './carga-masiva.controller';
import { CargaMasivaService } from './carga-masiva.service';
import { EgresadosController } from './egresados.controller';
import { EgresadosService } from './egresados.service';
import { RegistraduriaService } from './registraduria.service';

@Module({
  // Antes que /egresados/:id
  controllers: [CargaMasivaController, EgresadosController],
  providers: [EgresadosService, CargaMasivaService, RegistraduriaService],
  exports: [EgresadosService],
})
export class EgresadosModule {}
