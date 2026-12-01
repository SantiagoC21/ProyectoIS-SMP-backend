import { Body, Controller, Get, Ip, Param, ParseIntPipe, Post, Query, Res } from '@nestjs/common';
import { Rol } from '@prisma/client';
import type { Response } from 'express';
import { Roles } from '../common/decorators/roles.decorator';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import { SeleccionSiagieDto } from './dto/siagie.dto';
import { SiagieService } from './siagie.service';

@Controller('siagie')
export class SiagieController {
  constructor(private readonly siagie: SiagieService) {}

  /** GET /api/v1/siagie/validacion?aulaId=1&periodoId=1 -> errores + vista previa */
  @Get('validacion')
  async validar(@Query() dto: SeleccionSiagieDto, @UsuarioActual() usuario: UsuarioAutenticado) {
    const { errores, filas } = await this.siagie.construirReporte(dto, usuario);
    return { valido: errores.length === 0, totalErrores: errores.length, errores, totalFilas: filas.length, filas };
  }

  /** POST /api/v1/siagie/exportaciones — solo ADMIN (secretaría). */
  @Post('exportaciones')
  @Roles(Rol.ADMIN)
  exportar(@Body() dto: SeleccionSiagieDto, @UsuarioActual() usuario: UsuarioAutenticado, @Ip() ip: string) {
    return this.siagie.exportar(dto, usuario, ip);
  }

  /** GET /api/v1/siagie/exportaciones */
  @Get('exportaciones')
  @Roles(Rol.ADMIN)
  historial() {
    return this.siagie.historial();
  }

  /** GET /api/v1/siagie/exportaciones/:id/archivo -> descarga el CSV */
  @Get('exportaciones/:id/archivo')
  @Roles(Rol.ADMIN)
  async descargar(@Param('id', ParseIntPipe) id: number, @Res() res: Response) {
    const { nombre, contenido } = await this.siagie.obtenerArchivo(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
    res.send(contenido);
  }
}
