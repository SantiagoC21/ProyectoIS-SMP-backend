import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ES_PUBLICO } from '../decorators/public.decorator';
import type { UsuarioAutenticado } from '../interfaces/usuario-autenticado.interface';

interface PayloadJwt {
  sub: number;
  username: string;
  nombre: string;
  rol: UsuarioAutenticado['rol'];
}

/**
 * Verifica el encabezado "Authorization: Bearer <token>".
 * Si el token es válido, adjunta el usuario a request.usuario.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const esPublico = this.reflector.getAllAndOverride<boolean>(ES_PUBLICO, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (esPublico) return true;

    const req = context.switchToHttp().getRequest<Request & { usuario?: UsuarioAutenticado }>();
    const [tipo, token] = req.headers.authorization?.split(' ') ?? [];
    if (tipo !== 'Bearer' || !token) {
      throw new UnauthorizedException('Debe iniciar sesión.');
    }

    try {
      const payload = await this.jwt.verifyAsync<PayloadJwt>(token);
      req.usuario = { id: payload.sub, username: payload.username, nombre: payload.nombre, rol: payload.rol };
      return true;
    } catch {
      throw new UnauthorizedException('Sesión inválida o expirada.');
    }
  }
}
