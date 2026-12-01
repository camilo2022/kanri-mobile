import { createCrudService } from './crud.service'

/** Colecciones: CRUD genérico sobre /collections (all, find, store, update, remove y restore). */
export default createCrudService('/collections')
