import { Module } from '@nestjs/common';
import { AcademicoController } from './academico.controller';
import { AcademicoService } from './academico.service';
import { AccesoService } from './acceso.service';
import { PeriodosService } from './periodos.service';

@Module({
  controllers: [AcademicoController],
  providers: [AcademicoService, AccesoService, PeriodosService],
  exports: [AccesoService, PeriodosService],
})
export class AcademicoModule {}
