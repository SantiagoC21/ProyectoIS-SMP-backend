import { Injectable } from '@nestjs/common';
import { EstadoMatricula } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { tieneConsentimientoVigente } from '../common/domain/consentimiento';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import { AccesoService } from './acceso.service';

/** Consultas de catálogo que el frontend necesita para llenar sus filtros. */
@Injectable()
export class AcademicoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly acceso: AccesoService,
  ) {}

  async listarAulas(usuario: UsuarioAutenticado) {
    const permitidas = await this.acceso.aulasPermitidas(usuario);
    return this.prisma.aula.findMany({
      where: permitidas ? { id: { in: permitidas } } : undefined,
      include: { sede: { select: { id: true, nombre: true } } },
      orderBy: [{ grado: 'asc' }, { seccion: 'asc' }],
    });
  }

  /** Alumnos matriculados (activos) en un aula, con su apoderado y estado de consentimiento. */
  async listarAlumnosDeAula(usuario: UsuarioAutenticado, aulaId: number) {
    await this.acceso.verificarAula(usuario, aulaId);
    const matriculas = await this.prisma.matricula.findMany({
      where: { aulaId, estado: EstadoMatricula.ACTIVA },
      include: {
        alumno: {
          include: { apoderados: { include: { apoderado: { include: { consentimientos: true } } } } },
        },
      },
      orderBy: { alumno: { nombres: 'asc' } },
    });

    return matriculas.map((m) => ({
      matriculaId: m.id,
      alumnoId: m.alumno.id,
      nombres: m.alumno.nombres,
      dni: m.alumno.dni,
      codigoSiagie: m.alumno.codigoSiagie,
      apoderados: m.alumno.apoderados.map((rel) => ({
        id: rel.apoderado.id,
        nombres: rel.apoderado.nombres,
        telefono: rel.apoderado.telefono,
        parentesco: rel.parentesco,
        consentimientoVigente: tieneConsentimientoVigente(rel.apoderado.consentimientos),
      })),
    }));
  }

  listarCursos() {
    return this.prisma.curso.findMany({ orderBy: { id: 'asc' } });
  }

  listarPeriodos(anio?: number) {
    return this.prisma.periodo.findMany({
      where: anio ? { anio: { anio } } : undefined,
      orderBy: [{ anioId: 'desc' }, { numero: 'asc' }],
    });
  }
}
