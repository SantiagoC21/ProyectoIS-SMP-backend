import { Body, Controller, Delete, Get, HttpCode, Ip, Param, ParseIntPipe, Put, Query } from '@nestjs/common';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import { ConsultarNotasDto, RegistrarNotaDto } from './dto/notas.dto';
import { NotasService } from './notas.service';

@Controller('notas')
export class NotasController {
  constructor(private readonly notas: NotasService) {}

  /** GET /api/v1/notas?aulaId=1&periodoId=1&cursoId= */
  @Get()
  consultar(@Query() dto: ConsultarNotasDto, @UsuarioActual() usuario: UsuarioAutenticado) {
    return this.notas.consultar(dto, usuario);
  }

  /** PUT /api/v1/notas — crea o corrige la nota (idempotente). */
  @Put()
  registrar(@Body() dto: RegistrarNotaDto, @UsuarioActual() usuario: UsuarioAutenticado, @Ip() ip: string) {
    return this.notas.registrar(dto, usuario, ip);
  }

  /** DELETE /api/v1/notas/:id */
  @Delete(':id')
  @HttpCode(204)
  eliminar(@Param('id', ParseIntPipe) id: number, @UsuarioActual() usuario: UsuarioAutenticado, @Ip() ip: string) {
    return this.notas.eliminar(id, usuario, ip);
  }
}
