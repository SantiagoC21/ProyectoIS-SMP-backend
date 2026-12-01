import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Rol } from '@prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { UsuarioAutenticado } from '../interfaces/usuario-autenticado.interface';

/** Compara el rol del usuario con los roles exigidos por @Roles(...). */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requeridos = this.reflector.getAllAndOverride<Rol[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requeridos?.length) return true;

    const usuario = context.switchToHttp().getRequest<{ usuario?: UsuarioAutenticado }>().usuario;
    if (!usuario || !requeridos.includes(usuario.rol)) {
      throw new ForbiddenException('No tiene permisos para esta acción.');
    }
    return true;
  }
}
