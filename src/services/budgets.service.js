import { createCrudService } from './crud.service'

/** Presupuestos: CRUD genérico sobre /budgets (al editar, el backend solo recibe `quantity`). */
export default createCrudService('/budgets')
