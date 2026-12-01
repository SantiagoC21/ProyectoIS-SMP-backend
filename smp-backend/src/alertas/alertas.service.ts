import { ConflictException, Inject, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Alerta, CanalAlerta, EstadoAlerta, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { tieneConsentimientoVigente } from '../common/domain/consentimiento';
import { APODERADO_CON_CONSENTIMIENTO } from '../common/prisma/consultas';
import { formatoPeruano } from '../common/domain/fechas';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import { NOTIFICADOR, Notificador } from './notificador.service';
import type { ConsultarAlertasDto } from './dto/consultar-alertas.dto';

/** 1 envío inicial + 3 reintentos (RF-03). */
export const MAX_INTENTOS = 4;

export type ResultadoAlerta =
  | 'ENVIADA'
  | 'FALLIDA'
  | 'DUPLICADA'
  | 'SIN_CONSENTIMIENTO'
  | 'SIN_DESTINO';

export interface ResumenAlerta {
  apoderadoId: number;
  alertaId?: number;
  resultado: ResultadoAlerta;
}

@Injectable()
export class AlertasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
    @Inject(NOTIFICADOR) private readonly notificador: Notificador,
  ) {}

  /**
   * FUNCIONALIDAD CRÍTICA 2 — Alerta automática por falta.
   * Por cada apoderado del alumno que recibe alertas:
   *  - Sin consentimiento vigente (Ley 29733) -> no se envía.
   *  - Si ya existe una alerta para esa falta y canal -> no se duplica.
   *  - En otro caso se crea en PENDIENTE y se intenta enviar.
   */
  async generarPorFalta(asistenciaId: number, canal: CanalAlerta): Promise<ResumenAlerta[]> {
    const asistencia = await this.prisma.asistencia.findUniqueOrThrow({
      where: { id: asistenciaId },
      include: {
        matricula: {
          include: {
            alumno: {
              include: {
                apoderados: {
                  where: { recibeAlertas: true },
                  include: { apoderado: { include: APODERADO_CON_CONSENTIMIENTO } },
                },
              },
            },
          },
        },
      },
    });

    const alumno = asistencia.matricula.alumno;
    const resumen: ResumenAlerta[] = [];

    for (const { apoderado } of alumno.apoderados) {
      if (!tieneConsentimientoVigente(apoderado.consentimientos)) {
        resumen.push({ apoderadoId: apoderado.id, resultado: 'SIN_CONSENTIMIENTO' });
        continue;
      }

      const destino = canal === CanalAlerta.CORREO ? apoderado.correo : apoderado.telefono;
      if (!destino) {
        resumen.push({ apoderadoId: apoderado.id, resultado: 'SIN_DESTINO' });
        continue;
      }

      const clave = { asistenciaId_apoderadoId_canal: { asistenciaId, apoderadoId: apoderado.id, canal } };
      const existente = await this.prisma.alerta.findUnique({ where: clave });
      if (existente && existente.estado !== EstadoAlerta.ANULADA) {
        resumen.push({ apoderadoId: apoderado.id, alertaId: existente.id, resultado: 'DUPLICADA' });
        continue;
      }

      const mensaje =
        `Estimado(a) ${apoderado.nombres}: ${alumno.nombres} registró una falta el ` +
        `${formatoPeruano(asistencia.fecha)}. Por favor, comuníquese con el colegio. ` +
        `— Colegio San Martín de Porres, Huaraz`;

      // Si la alerta fue anulada antes (falta corregida y vuelta a marcar), se reutiliza.
      const alerta = existente
        ? await this.prisma.alerta.update({
            where: { id: existente.id },
            data: { estado: EstadoAlerta.PENDIENTE, mensaje, destino, error: null, intentos: 0, creadoEn: new Date() },
          })
        : await this.prisma.alerta.create({
            data: { asistenciaId, apoderadoId: apoderado.id, canal, destino, mensaje },
          });

      const enviada = await this.intentarEnvio(alerta);
      resumen.push({
        apoderadoId: apoderado.id,
        alertaId: alerta.id,
        resultado: enviada.estado === EstadoAlerta.ENVIADA ? 'ENVIADA' : 'FALLIDA',
      });
    }

    return resumen;
  }

  /** Si la falta se corrige (F -> P/T/J), las alertas aún no enviadas se anulan. */
  async anularPorCorreccion(asistenciaId: number): Promise<number> {
    const { count } = await this.prisma.alerta.updateMany({
      where: { asistenciaId, estado: { in: [EstadoAlerta.PENDIENTE, EstadoAlerta.FALLIDA] } },
      data: { estado: EstadoAlerta.ANULADA },
    });
    return count;
  }

  /** Bandeja de alertas con filtros por estado, canal y aula. */
  async consultar(filtro: ConsultarAlertasDto) {
    const where: Prisma.AlertaWhereInput = {
      ...(filtro.estado && { estado: filtro.estado }),
      ...(filtro.canal && { canal: filtro.canal }),
      ...(filtro.aulaId && { asistencia: { matricula: { aulaId: filtro.aulaId } } }),
    };
    return this.prisma.alerta.findMany({
      where,
      orderBy: { creadoEn: 'desc' },
      take: 200,
      include: {
        apoderado: { select: { id: true, nombres: true } },
        asistencia: {
          select: { fecha: true, matricula: { select: { alumno: { select: { id: true, nombres: true } } } } },
        },
      },
    });
  }

  /** Reenvío manual: exige consentimiento vigente y respeta el máximo de intentos. */
  async reenviar(id: number, usuario: UsuarioAutenticado, ip?: string): Promise<Alerta> {
    const alerta = await this.prisma.alerta.findUnique({
      where: { id },
      include: { apoderado: { include: APODERADO_CON_CONSENTIMIENTO } },
    });
    if (!alerta) throw new NotFoundException(`La alerta ${id} no existe.`);
    if (alerta.estado === EstadoAlerta.ANULADA) {
      throw new ConflictException('La alerta fue anulada porque la falta se corrigió.');
    }
    if (!tieneConsentimientoVigente(alerta.apoderado.consentimientos)) {
      throw new UnprocessableEntityException('El apoderado no tiene consentimiento vigente (Ley 29733).');
    }
    if (alerta.intentos >= MAX_INTENTOS) {
      throw new ConflictException(`Se alcanzó el máximo de ${MAX_INTENTOS} intentos de envío.`);
    }

    const resultado = await this.intentarEnvio(alerta);
    await this.auditoria.registrar({
      usuarioId: usuario.id,
      accion: 'ALERTA_REENVIO',
      tabla: 'alerta',
      idRegistro: id,
      despues: { estado: resultado.estado, intentos: resultado.intentos },
      ip,
    });
    return resultado;
  }

  /** Llama al proveedor y guarda el resultado (estado, intentos, fecha de envío o error). */
  private async intentarEnvio(alerta: Alerta): Promise<Alerta> {
    try {
      await this.notificador.enviar(alerta.canal, alerta.destino, alerta.mensaje);
      return await this.prisma.alerta.update({
        where: { id: alerta.id },
        data: { estado: EstadoAlerta.ENVIADA, intentos: { increment: 1 }, enviadoEn: new Date(), error: null },
      });
    } catch (e) {
      return this.prisma.alerta.update({
        where: { id: alerta.id },
        data: {
          estado: EstadoAlerta.FALLIDA,
          intentos: { increment: 1 },
          error: e instanceof Error ? e.message.slice(0, 500) : 'Error desconocido',
        },
      });
    }
  }
}
