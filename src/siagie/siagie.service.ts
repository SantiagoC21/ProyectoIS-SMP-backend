import { BadRequestException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { EstadoAsistencia, EstadoMatricula, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { AccesoService } from '../academico/acceso.service';
import { calcularEscala, esNotaValida, Escala } from '../common/domain/escala';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import { generarCsv } from './csv.util';
import type { SeleccionSiagieDto } from './dto/siagie.dto';

/** Una fila del archivo: alumno x curso. */
export interface FilaSiagie extends Record<string, string | number> {
  codigoSiagie: string;
  dni: string;
  alumno: string;
  area: string;
  bimestre: number;
  nota: number;
  calificacion: Escala;
  faltas: number;
}

export interface ErrorValidacion {
  alumno: string | null;
  campo: string;
  mensaje: string;
}

const COLUMNAS: { clave: keyof FilaSiagie; titulo: string }[] = [
  { clave: 'codigoSiagie', titulo: 'codigo_siagie' },
  { clave: 'dni', titulo: 'dni' },
  { clave: 'alumno', titulo: 'alumno' },
  { clave: 'area', titulo: 'area' },
  { clave: 'bimestre', titulo: 'bimestre' },
  { clave: 'nota', titulo: 'nota' },
  { clave: 'calificacion', titulo: 'calificacion' },
  { clave: 'faltas', titulo: 'faltas' },
];

@Injectable()
export class SiagieService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly acceso: AccesoService,
  ) {}

  /**
   * FUNCIONALIDAD CRÍTICA 4 — Validación previa (RF-07).
   * Revisa cada alumno del aula y devuelve TODOS los errores a la vez
   * (DNI, código SIAGIE, notas faltantes), además de las filas listas para exportar.
   * Las faltas se cuentan SOLO dentro del rango de fechas del bimestre.
   */
  async construirReporte(dto: SeleccionSiagieDto, usuario: UsuarioAutenticado) {
    await this.acceso.verificarAula(usuario, dto.aulaId);
    const [aula, periodo] = await Promise.all([
      this.prisma.aula.findUniqueOrThrow({ where: { id: dto.aulaId } }),
      this.prisma.periodo.findUnique({ where: { id: dto.periodoId } }),
    ]);
    if (!periodo) throw new NotFoundException(`El periodo ${dto.periodoId} no existe.`);
    if (periodo.anioId !== aula.anioId) {
      throw new BadRequestException('El bimestre no pertenece al año escolar del aula.');
    }

    const [cursos, matriculas] = await Promise.all([
      this.prisma.curso.findMany({ orderBy: { id: 'asc' } }),
      this.prisma.matricula.findMany({
        where: { aulaId: dto.aulaId, estado: EstadoMatricula.ACTIVA },
        include: { alumno: true, notas: { where: { periodoId: dto.periodoId } } },
        orderBy: { alumno: { nombres: 'asc' } },
      }),
    ]);

    // Faltas por matrícula dentro del bimestre (las justificadas "J" no cuentan).
    const faltas = await this.prisma.asistencia.groupBy({
      by: ['matriculaId'],
      where: {
        matriculaId: { in: matriculas.map((m) => m.id) },
        estado: EstadoAsistencia.F,
        fecha: { gte: periodo.fechaInicio, lte: periodo.fechaFin },
      },
      _count: { _all: true },
    });
    const faltasPorMatricula = new Map<number, number>(faltas.map((f) => [f.matriculaId, f._count._all]));

    const errores: ErrorValidacion[] = [];
    const filas: FilaSiagie[] = [];

    if (!matriculas.length) {
      errores.push({ alumno: null, campo: 'aula', mensaje: 'El aula no tiene alumnos matriculados.' });
    }

    for (const m of matriculas) {
      const { alumno } = m;
      if (!/^\d{8}$/.test(alumno.dni)) {
        errores.push({ alumno: alumno.nombres, campo: 'dni', mensaje: 'DNI inválido (deben ser 8 dígitos).' });
      }
      if (!alumno.codigoSiagie.trim()) {
        errores.push({ alumno: alumno.nombres, campo: 'codigoSiagie', mensaje: 'Falta el código SIAGIE.' });
      }

      for (const curso of cursos) {
        const nota = m.notas.find((n) => n.cursoId === curso.id);
        if (!nota || !esNotaValida(nota.valor)) {
          errores.push({ alumno: alumno.nombres, campo: curso.nombre, mensaje: 'Nota pendiente o inválida.' });
          continue;
        }
        filas.push({
          codigoSiagie: alumno.codigoSiagie,
          dni: alumno.dni,
          alumno: alumno.nombres,
          area: curso.nombre,
          bimestre: periodo.numero,
          nota: nota.valor,
          calificacion: calcularEscala(nota.valor),
          faltas: faltasPorMatricula.get(m.id) ?? 0,
        });
      }
    }

    return { aula, periodo, errores, filas: errores.length ? [] : filas };
  }

  /**
   * Genera el CSV y registra la exportación (RF-09).
   * Si hay errores también queda registrada (exitosa = false) y se responde 422 con el detalle.
   */
  async exportar(dto: SeleccionSiagieDto, usuario: UsuarioAutenticado, ip?: string) {
    const { aula, periodo, errores, filas } = await this.construirReporte(dto, usuario);
    const exitosa = errores.length === 0;

    const exportacion = await this.prisma.$transaction(async (tx) => {
      const registro = await tx.exportacionSiagie.create({
        data: {
          aulaId: aula.id,
          periodoId: periodo.id,
          formato: 'CSV',
          nRegistros: filas.length,
          exitosa,
          detalleErrores: exitosa ? Prisma.JsonNull : (errores as unknown as Prisma.InputJsonValue),
          contenido: exitosa ? generarCsv(COLUMNAS, filas) : null,
          usuarioId: usuario.id,
        },
      });
      await this.auditoria.registrar(
        {
          usuarioId: usuario.id,
          accion: exitosa ? 'SIAGIE_EXPORTACION' : 'SIAGIE_EXPORTACION_RECHAZADA',
          tabla: 'exportacion_siagie',
          idRegistro: registro.id,
          despues: { aula: aula.nombre, bimestre: periodo.numero, registros: filas.length, errores: errores.length },
          ip,
        },
        tx,
      );
      return registro;
    });

    if (!exitosa) {
      throw new UnprocessableEntityException({
        mensaje: `No se puede exportar: ${errores.length} error(es) por corregir.`,
        detalles: { exportacionId: exportacion.id, errores },
      });
    }

    const { contenido: _contenido, ...resumen } = exportacion;
    return resumen;
  }

  /** Historial de exportaciones (sin el contenido del archivo). */
  historial() {
    return this.prisma.exportacionSiagie.findMany({
      orderBy: { fechaHora: 'desc' },
      take: 100,
      select: {
        id: true,
        formato: true,
        nRegistros: true,
        exitosa: true,
        fechaHora: true,
        aula: { select: { id: true, nombre: true } },
        periodo: { select: { id: true, numero: true } },
        usuario: { select: { id: true, nombre: true } },
      },
    });
  }

  /** Re-descarga del archivo generado. */
  async obtenerArchivo(id: number): Promise<{ nombre: string; contenido: string }> {
    const exp = await this.prisma.exportacionSiagie.findUnique({
      where: { id },
      include: { aula: true, periodo: true },
    });
    if (!exp) throw new NotFoundException(`La exportación ${id} no existe.`);
    if (!exp.contenido) throw new NotFoundException('Esta exportación fue rechazada y no tiene archivo.');

    const aula = exp.aula.nombre.normalize('NFD').replace(/[^\w]+/g, '_');
    return { nombre: `SIAGIE_${aula}_B${exp.periodo.numero}_${exp.id}.csv`, contenido: exp.contenido };
  }
}
