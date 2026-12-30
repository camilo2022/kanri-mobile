import BloodTypesService from '../../services/blood_types.service'
import GendersService from '../../services/genders.service'
import { catalogOptions } from '../../hooks/useListFilters'

/** Filtros por columna de personas (people/List.js de la web; claves de Person::filterable_columns()). */
const SOURCES = {
  gender: { service: GendersService, list: 'genders' },
  blood_type: { service: BloodTypesService, list: 'blood_types' },
}

export const personFilters = {
  title: 'Filtrar Personas',
  fields: [
    { key: 'gender', label: 'Género' },
    { key: 'blood_type', label: 'Tipo de sangre' },
  ],
  fetchOptions: (key) => catalogOptions(SOURCES[key].service, SOURCES[key].list),
}
