import { createCrudService } from './crud.service'

/** Ciudades de un departamento: solo listado, GET /locations/cities/all/{department_id} (all(params, departmentId)). */
export default createCrudService('/locations/cities')
