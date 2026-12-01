import { Body, Controller, Get, Ip, Post, Put, Query } from '@nestjs/common';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import { AsistenciaService } from './asistencia.service';
import { ConsultarAsistenciaDto, RegistrarAsistenciaDto, TodosPresentesDto } from './dto/asistencia.dto';

@Controller('asistencia')
export class AsistenciaController {
  constructor(private readonly asistencia: AsistenciaService) {}

  /** GET /api/v1/asistencia?aulaId=1&fecha=2026-11-20 */
  @Get()
  consultar(@Query() dto: ConsultarAsistenciaDto, @UsuarioActual() usuario: UsuarioAutenticado) {
    return this.asistencia.consultar(dto, usuario);
  }

  /** PUT /api/v1/asistencia — idempotente: crea o corrige el registro del día. */
  @Put()
  registrar(@Body() dto: RegistrarAsistenciaDto, @UsuarioActual() usuario: UsuarioAutenticado, @Ip() ip: string) {
    return this.asistencia.registrar(dto, usuario, ip);
  }

  /** POST /api/v1/asistencia/todos-presentes */
  @Post('todos-presentes')
  todosPresentes(@Body() dto: TodosPresentesDto, @UsuarioActual() usuario: UsuarioAutenticado, @Ip() ip: string) {
    return this.asistencia.todosPresentes(dto, usuario, ip);
  }
}
