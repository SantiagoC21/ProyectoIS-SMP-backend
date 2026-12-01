import { Controller, Get, HttpCode, Ip, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import { AlertasService } from './alertas.service';
import { ConsultarAlertasDto } from './dto/consultar-alertas.dto';

@Controller('alertas')
export class AlertasController {
  constructor(private readonly alertas: AlertasService) {}

  /** GET /api/v1/alertas?estado=&canal=&aulaId= */
  @Get()
  consultar(@Query() filtro: ConsultarAlertasDto) {
    return this.alertas.consultar(filtro);
  }

  /** POST /api/v1/alertas/:id/reenviar */
  @Post(':id/reenviar')
  @HttpCode(200)
  reenviar(
    @Param('id', ParseIntPipe) id: number,
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Ip() ip: string,
  ) {
    return this.alertas.reenviar(id, usuario, ip);
  }
}
