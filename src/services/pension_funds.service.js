import { createCrudService } from './crud.service'

/** Fondos de Pensión: CRUD genérico sobre /pension_funds (all, find, store, update, remove y restore). */
export default createCrudService('/pension_funds')
