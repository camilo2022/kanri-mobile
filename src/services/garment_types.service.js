import { createCrudService } from './crud.service'

/** Tipos de Prenda: CRUD genérico sobre /typification/garment_types (all, find, store, update, remove y restore). */
export default createCrudService('/typification/garment_types')
