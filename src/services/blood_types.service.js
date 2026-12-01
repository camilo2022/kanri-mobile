import { createCrudService } from './crud.service'

/** Tipos de Sangre: CRUD genérico sobre /typification/blood_types (all, find, store, update, remove y restore). */
export default createCrudService('/typification/blood_types')
