import { SetMetadata } from '@nestjs/common';

export const ES_PUBLICO = 'esPublico';

/** Marca una ruta como accesible sin token (ej. login). */
export const Public = () => SetMetadata(ES_PUBLICO, true);
