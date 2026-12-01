import { createCrudService } from './crud.service'

/** Permisos: CRUD genérico sobre /authorization/permissions (all, find, store, update, remove y restore). */
export default createCrudService('/authorization/permissions')
