import { createCrudService } from './crud.service'

/** Clientes: CRUD genérico sobre /customers (all, find, store, update, remove y restore). */
export default createCrudService('/customers')
