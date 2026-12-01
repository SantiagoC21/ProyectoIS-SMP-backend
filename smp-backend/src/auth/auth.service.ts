import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import type { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly auditoria: AuditoriaService,
  ) {}

  /**
   * Inicio de sesión:
   * 1. Busca el usuario activo.
   * 2. Compara la contraseña con el hash bcrypt (nunca se guarda en texto plano).
   * 3. Firma un JWT con id, nombre y rol.
   * El mensaje de error es genérico para no revelar si el usuario existe.
   */
  async login(dto: LoginDto, ip?: string): Promise<{ accessToken: string; usuario: UsuarioAutenticado }> {
    const usuario = await this.prisma.usuario.findUnique({ where: { username: dto.username } });
    const valido = usuario?.activo === true && (await bcrypt.compare(dto.password, usuario.passwordHash));

    if (!usuario || !valido) {
      await this.auditoria.registrar({
        usuarioId: usuario?.id ?? null,
        accion: 'LOGIN_FALLIDO',
        tabla: 'usuario',
        despues: { username: dto.username },
        ip,
      });
      throw new UnauthorizedException('Usuario o contraseña incorrectos.');
    }

    await this.prisma.usuario.update({ where: { id: usuario.id }, data: { ultimoAcceso: new Date() } });
    await this.auditoria.registrar({ usuarioId: usuario.id, accion: 'LOGIN', tabla: 'usuario', idRegistro: usuario.id, ip });

    const datos: UsuarioAutenticado = {
      id: usuario.id,
      username: usuario.username,
      nombre: usuario.nombre,
      rol: usuario.rol,
    };
    const accessToken = await this.jwt.signAsync({
      sub: datos.id,
      username: datos.username,
      nombre: datos.nombre,
      rol: datos.rol,
    });
    return { accessToken, usuario: datos };
  }
}
