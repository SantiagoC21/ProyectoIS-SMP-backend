import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Aula, Periodo } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Reglas sobre bimestres compartidas por notas y exportación SIAGIE. */
@Injectable()
export class PeriodosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * El bimestre debe existir y pertenecer al mismo año escolar que el aula.
   * Devuelve ambos para que el llamador no tenga que volver a consultarlos.
   */
  async validarPeriodoDelAula(periodoId: number, aulaId: number): Promise<{ periodo: Periodo; aula: Aula }> {
    const [periodo, aula] = await Promise.all([
      this.prisma.periodo.findUnique({ where: { id: periodoId } }),
      this.prisma.aula.findUnique({ where: { id: aulaId } }),
    ]);
    if (!aula) throw new NotFoundException(`El aula ${aulaId} no existe.`);
    if (!periodo) throw new NotFoundException(`El periodo ${periodoId} no existe.`);
    if (periodo.anioId !== aula.anioId) {
      throw new BadRequestException('El bimestre no pertenece al año escolar del aula.');
    }
    return { periodo, aula };
  }
}
