import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EstadoMatricula, Nota } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { AccesoService } from '../academico/acceso.service';
import { calcularEscala } from '../common/domain/escala';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import type { ConsultarNotasDto, RegistrarNotaDto } from './dto/notas.dto';

/** Nota con su escala literal calculada (no se guarda: se deriva siempre del valor). */
const conEscala = (n: Nota) => ({ ...n, escala: calcularEscala(n.valor) });

const promedio = (valores: number[]): number | null =>
  valores.length ? Math.round((valores.reduce((s, v) => s + v, 0) / valores.length) * 10) / 10 : null;

@Injectable()
export class NotasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly acceso: AccesoService,
  ) {}

  /**
   * Matriz de notas de un aula en un bimestre: filas = alumnos, columnas = cursos.
   * El docente solo ve los cursos que dicta en esa aula.
   */
  async consultar(dto: ConsultarNotasDto, usuario: UsuarioAutenticado) {
    await this.acceso.verificarAula(usuario, dto.aulaId);
    await this.obtenerPeriodoDelAula(dto.periodoId, dto.aulaId);

    const permitidos = await this.acceso.cursosPermitidos(usuario, dto.aulaId);
    if (dto.cursoId) await this.acceso.verificarCurso(usuario, dto.aulaId, dto.cursoId);
    const cursos = await this.prisma.curso.findMany({
      where: dto.cursoId ? { id: dto.cursoId } : permitidos ? { id: { in: permitidos } } : undefined,
      orderBy: { id: 'asc' },
    });
    const cursoIds = cursos.map((c) => c.id);

    const matriculas = await this.prisma.matricula.findMany({
      where: { aulaId: dto.aulaId, estado: EstadoMatricula.ACTIVA },
      include: {
        alumno: { select: { id: true, nombres: true, dni: true } },
        notas: { where: { periodoId: dto.periodoId, cursoId: { in: cursoIds } } },
      },
      orderBy: { alumno: { nombres: 'asc' } },
    });

    const filas = matriculas.map((m) => ({
      matriculaId: m.id,
      alumno: m.alumno,
      notas: Object.fromEntries(
        cursoIds.map((cursoId) => {
          const nota = m.notas.find((n) => n.cursoId === cursoId);
          return [cursoId, nota ? conEscala(nota) : null];
        }),
      ),
      promedio: promedio(m.notas.map((n) => n.valor)),
    }));

    const promediosPorCurso = Object.fromEntries(
      cursoIds.map((cursoId) => [
        cursoId,
        promedio(matriculas.flatMap((m) => m.notas.filter((n) => n.cursoId === cursoId).map((n) => n.valor))),
      ]),
    );

    return { aulaId: dto.aulaId, periodoId: dto.periodoId, cursos, filas, promediosPorCurso };
  }

  /**
   * FUNCIONALIDAD CRÍTICA 3 — Registro de nota vigesimal 0-20.
   * Valida: matrícula activa, bimestre del mismo año escolar y que el docente
   * dicte ese curso en el aula. Guarda nota + auditoría (valor anterior y nuevo).
   */
  async registrar(dto: RegistrarNotaDto, usuario: UsuarioAutenticado, ip?: string) {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: dto.matriculaId },
      include: { alumno: { select: { nombres: true } } },
    });
    if (!matricula) throw new NotFoundException(`La matrícula ${dto.matriculaId} no existe.`);
    if (matricula.estado !== EstadoMatricula.ACTIVA) {
      throw new BadRequestException('No se pueden registrar notas a un alumno retirado.');
    }

    await this.acceso.verificarAula(usuario, matricula.aulaId);
    const curso = await this.prisma.curso.findUnique({ where: { id: dto.cursoId } });
    if (!curso) throw new NotFoundException(`El curso ${dto.cursoId} no existe.`);
    await this.acceso.verificarCurso(usuario, matricula.aulaId, dto.cursoId);
    await this.obtenerPeriodoDelAula(dto.periodoId, matricula.aulaId);

    const clave = {
      matriculaId_cursoId_periodoId: { matriculaId: dto.matriculaId, cursoId: dto.cursoId, periodoId: dto.periodoId },
    };
    const anterior = await this.prisma.nota.findUnique({ where: clave });

    const nota = await this.prisma.$transaction(async (tx) => {
      const guardada = await tx.nota.upsert({
        where: clave,
        create: { ...dto, registradoPorId: usuario.id },
        update: { valor: dto.valor, registradoPorId: usuario.id },
      });
      await this.auditoria.registrar(
        {
          usuarioId: usuario.id,
          accion: anterior ? 'NOTA_CORRECCION' : 'NOTA_REGISTRO',
          tabla: 'nota',
          idRegistro: guardada.id,
          antes: anterior ? { valor: anterior.valor } : null,
          despues: { valor: guardada.valor, alumno: matricula.alumno.nombres, curso: curso.nombre },
          ip,
        },
        tx,
      );
      return guardada;
    });

    return conEscala(nota);
  }

  /** Elimina una nota (vuelve a quedar "pendiente"). */
  async eliminar(id: number, usuario: UsuarioAutenticado, ip?: string): Promise<void> {
    const nota = await this.prisma.nota.findUnique({ where: { id }, include: { matricula: true } });
    if (!nota) throw new NotFoundException(`La nota ${id} no existe.`);
    await this.acceso.verificarAula(usuario, nota.matricula.aulaId);
    await this.acceso.verificarCurso(usuario, nota.matricula.aulaId, nota.cursoId);

    await this.prisma.$transaction(async (tx) => {
      await tx.nota.delete({ where: { id } });
      await this.auditoria.registrar(
        { usuarioId: usuario.id, accion: 'NOTA_ELIMINACION', tabla: 'nota', idRegistro: id, antes: { valor: nota.valor }, ip },
        tx,
      );
    });
  }

  /** El bimestre debe existir y pertenecer al mismo año escolar que el aula. */
  private async obtenerPeriodoDelAula(periodoId: number, aulaId: number) {
    const [periodo, aula] = await Promise.all([
      this.prisma.periodo.findUnique({ where: { id: periodoId } }),
      this.prisma.aula.findUniqueOrThrow({ where: { id: aulaId } }),
    ]);
    if (!periodo) throw new NotFoundException(`El periodo ${periodoId} no existe.`);
    if (periodo.anioId !== aula.anioId) {
      throw new BadRequestException('El bimestre no pertenece al año escolar del aula.');
    }
    return periodo;
  }
}
