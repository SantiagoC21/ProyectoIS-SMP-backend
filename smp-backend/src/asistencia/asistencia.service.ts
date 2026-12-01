import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CanalAlerta, EstadoAsistencia, EstadoMatricula, OrigenAsistencia } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { AccesoService } from '../academico/acceso.service';
import { AlertasService, ResumenAlerta } from '../alertas/alertas.service';
import { tieneConsentimientoVigente } from '../common/domain/consentimiento';
import { ALUMNO_CON_APODERADOS } from '../common/prisma/consultas';
import { aTexto, esFinDeSemana, hoyEnLima, parsearFecha } from '../common/domain/fechas';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import type { ConsultarAsistenciaDto, RegistrarAsistenciaDto, TodosPresentesDto } from './dto/asistencia.dto';

@Injectable()
export class AsistenciaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly acceso: AccesoService,
    private readonly alertas: AlertasService,
  ) {}

  /** Lista de asistencia de un aula en una fecha (alumnos sin registro vienen con estado null). */
  async consultar(dto: ConsultarAsistenciaDto, usuario: UsuarioAutenticado) {
    await this.acceso.verificarAula(usuario, dto.aulaId);
    const fecha = await this.validarFecha(dto.fecha, dto.aulaId);

    const matriculas = await this.prisma.matricula.findMany({
      where: { aulaId: dto.aulaId, estado: EstadoMatricula.ACTIVA },
      include: {
        alumno: { include: ALUMNO_CON_APODERADOS },
        asistencias: { where: { fecha } },
      },
      orderBy: { alumno: { nombres: 'asc' } },
    });

    return {
      aulaId: dto.aulaId,
      fecha: dto.fecha,
      alumnos: matriculas.map((m) => {
        const registro = m.asistencias[0];
        return {
          matriculaId: m.id,
          alumnoId: m.alumno.id,
          nombres: m.alumno.nombres,
          dni: m.alumno.dni,
          estado: registro?.estado ?? null,
          origen: registro?.origen ?? null,
          motivoJustificacion: registro?.motivoJustificacion ?? null,
          consentimientoVigente: m.alumno.apoderados.some((r) =>
            tieneConsentimientoVigente(r.apoderado.consentimientos),
          ),
        };
      }),
    };
  }

  /**
   * FUNCIONALIDAD CRÍTICA 1 — Registro de asistencia (P/T/F/J).
   * 1. Valida permisos del docente, la matrícula y la fecha.
   * 2. Guarda (o corrige) el registro y su auditoría en una sola transacción.
   * 3. Si es FALTA -> genera la alerta al apoderado (solo con consentimiento).
   *    Si antes era falta y se corrige -> anula las alertas aún no enviadas.
   */
  async registrar(dto: RegistrarAsistenciaDto, usuario: UsuarioAutenticado, ip?: string) {
    await this.acceso.verificarAula(usuario, dto.aulaId);
    const fecha = await this.validarFecha(dto.fecha, dto.aulaId);

    const matricula = await this.prisma.matricula.findFirst({
      where: { alumnoId: dto.alumnoId, aulaId: dto.aulaId, estado: EstadoMatricula.ACTIVA },
      include: { alumno: { select: { nombres: true } } },
    });
    if (!matricula) {
      throw new NotFoundException('El alumno no tiene matrícula activa en esta aula.');
    }

    const clave = { matriculaId_fecha: { matriculaId: matricula.id, fecha } };
    const anterior = await this.prisma.asistencia.findUnique({ where: clave });
    const motivo = dto.estado === EstadoAsistencia.J ? dto.motivoJustificacion : null;

    const asistencia = await this.prisma.$transaction(async (tx) => {
      const guardada = await tx.asistencia.upsert({
        where: clave,
        create: {
          matriculaId: matricula.id,
          fecha,
          estado: dto.estado,
          origen: OrigenAsistencia.MANUAL,
          motivoJustificacion: motivo,
          registradoPorId: usuario.id,
        },
        update: { estado: dto.estado, motivoJustificacion: motivo, registradoPorId: usuario.id },
      });
      await this.auditoria.registrar(
        {
          usuarioId: usuario.id,
          accion: anterior ? 'ASISTENCIA_CORRECCION' : 'ASISTENCIA_REGISTRO',
          tabla: 'asistencia',
          idRegistro: guardada.id,
          antes: anterior ? { estado: anterior.estado, motivo: anterior.motivoJustificacion } : null,
          despues: { estado: guardada.estado, motivo: guardada.motivoJustificacion, alumno: matricula.alumno.nombres },
          ip,
        },
        tx,
      );
      return guardada;
    });

    // Las alertas se procesan después de confirmar la transacción:
    // si el proveedor de mensajería falla, la asistencia ya quedó guardada.
    let alertas: ResumenAlerta[] = [];
    let alertasAnuladas = 0;
    if (asistencia.estado === EstadoAsistencia.F) {
      alertas = await this.alertas.generarPorFalta(asistencia.id, dto.canal ?? CanalAlerta.WHATSAPP);
    } else if (anterior?.estado === EstadoAsistencia.F) {
      alertasAnuladas = await this.alertas.anularPorCorreccion(asistencia.id);
    }

    return { asistencia, alertas, alertasAnuladas };
  }

  /**
   * "Marcar todos presentes".
   * Por defecto solo completa a los alumnos sin registro, para no borrar
   * tardanzas o faltas ya marcadas. Con sobrescribir=true pone a todos en P.
   */
  async todosPresentes(dto: TodosPresentesDto, usuario: UsuarioAutenticado, ip?: string) {
    await this.acceso.verificarAula(usuario, dto.aulaId);
    const fecha = await this.validarFecha(dto.fecha, dto.aulaId);

    const matriculas = await this.prisma.matricula.findMany({
      where: { aulaId: dto.aulaId, estado: EstadoMatricula.ACTIVA },
      select: { id: true },
    });
    const ids = matriculas.map((m) => m.id);
    const existentes = await this.prisma.asistencia.findMany({
      where: { matriculaId: { in: ids }, fecha },
      select: { id: true, matriculaId: true, estado: true },
    });
    const conRegistro = new Set(existentes.map((e) => e.matriculaId));
    const faltasCorregidas = dto.sobrescribir
      ? existentes.filter((e) => e.estado === EstadoAsistencia.F).map((e) => e.id)
      : [];

    const resultado = await this.prisma.$transaction(async (tx) => {
      const creados = await tx.asistencia.createMany({
        data: ids
          .filter((id) => !conRegistro.has(id))
          .map((matriculaId) => ({ matriculaId, fecha, estado: EstadoAsistencia.P, registradoPorId: usuario.id })),
      });
      const actualizados = dto.sobrescribir
        ? await tx.asistencia.updateMany({
            where: { matriculaId: { in: ids }, fecha, estado: { not: EstadoAsistencia.P } },
            data: { estado: EstadoAsistencia.P, motivoJustificacion: null, registradoPorId: usuario.id },
          })
        : { count: 0 };

      await this.auditoria.registrar(
        {
          usuarioId: usuario.id,
          accion: 'ASISTENCIA_TODOS_PRESENTES',
          tabla: 'asistencia',
          despues: { aulaId: dto.aulaId, fecha: dto.fecha, creados: creados.count, actualizados: actualizados.count },
          ip,
        },
        tx,
      );
      return { creados: creados.count, actualizados: actualizados.count };
    });

    let alertasAnuladas = 0;
    for (const asistenciaId of faltasCorregidas) {
      alertasAnuladas += await this.alertas.anularPorCorreccion(asistenciaId);
    }
    return { ...resultado, sinCambios: ids.length - resultado.creados - resultado.actualizados, alertasAnuladas };
  }

  /**
   * Reglas de la fecha de asistencia:
   * - formato válido y fecha existente,
   * - no futura (hora de Lima),
   * - de lunes a viernes,
   * - dentro del año escolar del aula.
   */
  private async validarFecha(texto: string, aulaId: number): Promise<Date> {
    const fecha = parsearFecha(texto);
    if (!fecha) throw new BadRequestException(`La fecha ${texto} no es válida.`);
    if (texto > hoyEnLima()) throw new BadRequestException('No se puede registrar asistencia en una fecha futura.');
    if (esFinDeSemana(fecha)) throw new BadRequestException('No hay clases los sábados ni domingos.');

    const aula = await this.prisma.aula.findUniqueOrThrow({ where: { id: aulaId }, include: { anio: true } });
    if (fecha < aula.anio.fechaInicio || fecha > aula.anio.fechaFin) {
      throw new BadRequestException(
        `La fecha debe estar dentro del año escolar ${aula.anio.anio} ` +
          `(${aTexto(aula.anio.fechaInicio)} a ${aTexto(aula.anio.fechaFin)}).`,
      );
    }
    return fecha;
  }
}
