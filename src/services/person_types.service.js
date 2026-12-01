import { createCrudService } from './crud.service'

/** Tipos de Persona: CRUD genérico sobre /typification/person_types (all, find, store, update, remove y restore). */
export default createCrudService('/typification/person_types')
