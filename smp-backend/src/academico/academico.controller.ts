import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import { AcademicoService } from './academico.service';

@Controller()
export class AcademicoController {
  constructor(private readonly academico: AcademicoService) {}

  /** GET /api/v1/aulas (el docente solo ve sus aulas) */
  @Get('aulas')
  aulas(@UsuarioActual() usuario: UsuarioAutenticado) {
    return this.academico.listarAulas(usuario);
  }

  /** GET /api/v1/aulas/:id/alumnos */
  @Get('aulas/:id/alumnos')
  alumnos(@UsuarioActual() usuario: UsuarioAutenticado, @Param('id', ParseIntPipe) aulaId: number) {
    return this.academico.listarAlumnosDeAula(usuario, aulaId);
  }

  /** GET /api/v1/cursos */
  @Get('cursos')
  cursos() {
    return this.academico.listarCursos();
  }

  /** GET /api/v1/periodos?anio=2026 */
  @Get('periodos')
  periodos(@Query('anio', new ParseIntPipe({ optional: true })) anio?: number) {
    return this.academico.listarPeriodos(anio);
  }
}
