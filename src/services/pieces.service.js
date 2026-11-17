import { createCrudService } from './crud.service'

/**
 * Catálogo de piezas (kanri-frontend/src/services/pieces.service.js). GET /pieces/all, con el permiso pieces.all (o los
 * de configuración de procesos). Sin parámetros trae todas las piezas activas.
 */
export const piecesService = createCrudService('/pieces')
