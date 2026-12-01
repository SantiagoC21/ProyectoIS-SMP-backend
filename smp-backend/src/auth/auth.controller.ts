import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import { UsuarioActual } from '../common/decorators/usuario-actual.decorator';
import type { UsuarioAutenticado } from '../common/interfaces/usuario-autenticado.interface';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** POST /api/v1/auth/login -> { accessToken, usuario } */
  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.auth.login(dto, ip);
  }

  /** GET /api/v1/auth/me -> usuario del token */
  @Get('me')
  me(@UsuarioActual() usuario: UsuarioAutenticado) {
    return usuario;
  }
}
