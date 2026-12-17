import { Module } from '@nestjs/common';
import { CarrerasController } from './especialidades.controller';
import { CarrerasService } from './especialidades.service';

@Module({
  controllers: [CarrerasController],
  providers: [CarrerasService],
})
export class CarrerasModule {}
