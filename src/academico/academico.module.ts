import { Module } from '@nestjs/common';
import { AcademicoController } from './academico.controller';
import { AcademicoService } from './academico.service';
import { AccesoService } from './acceso.service';

@Module({
  controllers: [AcademicoController],
  providers: [AcademicoService, AccesoService],
  exports: [AccesoService],
})
export class AcademicoModule {}
