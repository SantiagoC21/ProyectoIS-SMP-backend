import { Injectable, Logger } from '@nestjs/common';
import type { CanalAlerta } from '@prisma/client';

/**
 * Contrato del proveedor de mensajería.
 * Hoy se usa un notificador SIMULADO; para producción se crea otra clase
 * (WhatsApp Business Cloud API, SMTP) que implemente esta interfaz.
 */
export interface Notificador {
  enviar(canal: CanalAlerta, destino: string, mensaje: string): Promise<void>;
}

export const NOTIFICADOR = Symbol('NOTIFICADOR');

@Injectable()
export class NotificadorSimulado implements Notificador {
  private readonly logger = new Logger('NotificadorSimulado');

  async enviar(canal: CanalAlerta, destino: string, mensaje: string): Promise<void> {
    // Simula un destino inválido (ej. "+51 000000000") para probar el flujo de error y reintento.
    const digitos = destino.replace(/\D/g, '');
    if (/^(51)?0+$/.test(digitos)) {
      throw new Error('Número de destino no válido (simulado).');
    }
    this.logger.log(`[${canal}] -> ${destino}: ${mensaje}`);
  }
}
