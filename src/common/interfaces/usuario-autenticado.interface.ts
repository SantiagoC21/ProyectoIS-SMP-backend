import type { Rol } from '@prisma/client';

/** Datos del usuario que viajan dentro del JWT y se adjuntan a cada request. */
export interface UsuarioAutenticado {
  id: number;
  username: string;
  nombre: string;
  rol: Rol;
}
