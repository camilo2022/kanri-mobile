import { createCrudService } from './crud.service'

/** Departamentos de un país: solo listado, GET /locations/departments/all/{country_id} (all(params, countryId)). */
export default createCrudService('/locations/departments')
