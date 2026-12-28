/**
 * Permisos con los que el backend deja leer las listas auxiliares de los formularios (basta uno). Sin ninguno la lista
 * responde 403: el formulario no la pide y lo avisa.
 */
const PEOPLE = ['people.store', 'people.update', 'supplier_types.suppliers.store', 'supplier_types.suppliers.update']

// Países, departamentos y ciudades (CountryAllRequest, DepartmentAllRequest y CityAllRequest)
export const LOCATION_LISTS = ['locations.countries.all', ...PEOPLE]

// Tipos de persona con sus tipos de documento (PersonTypeAllRequest)
export const PERSON_TYPE_LISTS = ['person_types.all', ...PEOPLE]

// Empleados (EmployeeAllRequest)
export const EMPLOYEE_LISTS = [
  'employees.all',
  'users.store',
  'workflow.processes.settings',
  'workflow.processes.subprocesses.settings',
  'workflow.processes.subprocesses.operations.settings',
  'supply_types.supplies.store',
  'supply_types.supplies.update',
  'technical_sheets.store',
  'technical_sheets.update',
  'technical_sheets.transformations.store',
  'technical_sheets.transformations.update',
  'notification_types.update',
]

export const canAny = (can, permissions) => permissions.some((permission) => can(permission))
