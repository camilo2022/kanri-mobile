import { createCrudService } from './crud.service'

/** Bancos: CRUD genérico sobre /banks (all, find, store, update, remove y restore). */
export default createCrudService('/banks')
