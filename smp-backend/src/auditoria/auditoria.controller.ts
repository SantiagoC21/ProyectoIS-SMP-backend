import { Controller, Get, Query } from '@nestjs/common';
import { Rol } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { AuditoriaService } from './auditoria.service';
import { ConsultarAuditoriaDto } from './dto/consultar-auditoria.dto';

@Controller('auditoria')
@Roles(Rol.ADMIN)
export class AuditoriaController {
  constructor(private readonly auditoria: AuditoriaService) {}

  /** GET /api/v1/auditoria?usuarioId=&accion=&pagina=&tamanio= */
  @Get()
  consultar(@Query() filtro: ConsultarAuditoriaDto) {
    return this.auditoria.consultar(filtro);
  }
}
