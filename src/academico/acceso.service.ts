import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Rol } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';

/**
 * Reglas de autorización por datos (no solo por rol):
 * - ADMIN accede a todas las aulas y cursos.
 * - DOCENTE solo a las aulas/cursos que tiene asignados en AsignacionDocente.
 */
@Injectable()
export class AccesoService {
  constructor(private readonly prisma: PrismaService) {}

  /** IDs de aulas visibles para el usuario (null = todas). */
  async aulasPermitidas(usuario: UsuarioAutenticado): Promise<number[] | null> {
    if (usuario.rol === Rol.ADMIN) return null;
    const asignaciones = await this.prisma.asignacionDocente.findMany({
      where: { docenteId: usuario.id },
      select: { aulaId: true },
      distinct: ['aulaId'],
    });
    return asignaciones.map((a) => a.aulaId);
  }

  /** IDs de cursos que el usuario puede calificar en un aula (null = todos). */
  async cursosPermitidos(usuario: UsuarioAutenticado, aulaId: number): Promise<number[] | null> {
    if (usuario.rol === Rol.ADMIN) return null;
    const asignaciones = await this.prisma.asignacionDocente.findMany({
      where: { docenteId: usuario.id, aulaId },
      select: { cursoId: true },
    });
    return asignaciones.map((a) => a.cursoId);
  }

  /** Lanza 404 si el aula no existe y 403 si el docente no la tiene asignada. */
  async verificarAula(usuario: UsuarioAutenticado, aulaId: number): Promise<void> {
    const aula = await this.prisma.aula.findUnique({ where: { id: aulaId }, select: { id: true } });
    if (!aula) throw new NotFoundException(`El aula ${aulaId} no existe.`);

    const permitidas = await this.aulasPermitidas(usuario);
    if (permitidas && !permitidas.includes(aulaId)) {
      throw new ForbiddenException('No tiene asignada esta aula.');
    }
  }

  /** Lanza 403 si el docente no dicta ese curso en esa aula. */
  async verificarCurso(usuario: UsuarioAutenticado, aulaId: number, cursoId: number): Promise<void> {
    const permitidos = await this.cursosPermitidos(usuario, aulaId);
    if (permitidos && !permitidos.includes(cursoId)) {
      throw new ForbiddenException('No tiene asignado este curso en el aula.');
    }
  }
}
