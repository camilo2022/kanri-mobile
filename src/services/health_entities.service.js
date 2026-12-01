import { createCrudService } from './crud.service'

/** Entidades de Salud: CRUD genérico sobre /health_entities (all, find, store, update, remove y restore). */
export default createCrudService('/health_entities')
