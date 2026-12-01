import { createCrudService } from './crud.service'

/** Roles: CRUD genérico sobre /authorization/roles (all, find, store, update, remove y restore). */
export default createCrudService('/authorization/roles')
