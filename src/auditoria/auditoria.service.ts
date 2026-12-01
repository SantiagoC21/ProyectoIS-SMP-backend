import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { ConsultarAuditoriaDto } from './dto/consultar-auditoria.dto';

export interface EventoAuditoria {
  usuarioId?: number | null;
  accion: string;
  tabla: string;
  idRegistro?: string | number | null;
  antes?: unknown;
  despues?: unknown;
  ip?: string | null;
}

/** Cliente normal o cliente de transacción: así la bitácora se guarda junto con el cambio. */
type Db = PrismaService | Prisma.TransactionClient;

/**
 * Bitácora de auditoría (RNF-03, Ley N° 29733).
 * Guarda quién hizo qué, sobre qué tabla y con qué valor anterior/nuevo.
 */
@Injectable()
export class AuditoriaService {
  constructor(private readonly prisma: PrismaService) {}

  async registrar(evento: EventoAuditoria, db: Db = this.prisma): Promise<void> {
    await db.logAuditoria.create({
      data: {
        usuarioId: evento.usuarioId ?? null,
        accion: evento.accion,
        tabla: evento.tabla,
        idRegistro: evento.idRegistro != null ? String(evento.idRegistro) : null,
        valorAnterior: aJson(evento.antes),
        valorNuevo: aJson(evento.despues),
        ip: evento.ip ?? null,
      },
    });
  }

  /** Consulta paginada de la bitácora (solo ADMIN). */
  async consultar(filtro: ConsultarAuditoriaDto) {
    const where: Prisma.LogAuditoriaWhereInput = {
      ...(filtro.usuarioId && { usuarioId: filtro.usuarioId }),
      ...(filtro.accion && { accion: { contains: filtro.accion, mode: 'insensitive' } }),
    };
    const [total, registros] = await this.prisma.$transaction([
      this.prisma.logAuditoria.count({ where }),
      this.prisma.logAuditoria.findMany({
        where,
        orderBy: { fechaHora: 'desc' },
        skip: (filtro.pagina - 1) * filtro.tamanio,
        take: filtro.tamanio,
        include: { usuario: { select: { nombre: true, username: true } } },
      }),
    ]);
    return {
      total,
      pagina: filtro.pagina,
      tamanio: filtro.tamanio,
      // BigInt no se serializa a JSON: se convierte a string
      registros: registros.map((r) => ({ ...r, id: r.id.toString() })),
    };
  }
}

/** Convierte un valor a JSON seguro para Prisma (fechas -> texto). */
function aJson(valor: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (valor === undefined || valor === null) return Prisma.JsonNull;
  return JSON.parse(JSON.stringify(valor)) as Prisma.InputJsonValue;
}
