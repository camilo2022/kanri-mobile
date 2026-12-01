import { createCrudService } from './crud.service'

/** Cajas de Compensación: CRUD genérico sobre /compensation_funds (all, find, store, update, remove y restore). */
export default createCrudService('/compensation_funds')
