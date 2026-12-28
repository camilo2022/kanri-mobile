import EmployeesService from '../../services/employees.service'
import { personName } from '../../utils/personName'

/** Respuesta de un empleado con `name`, que es lo que muestra `AssignList` en el encabezado y al confirmar. */
export const withName = (response) => {
  const employee = response.data?.employee
  return employee ? { ...response, data: { ...response.data, employee: { ...employee, name: personName(employee.person) } } } : response
}

export const findEmployee = (id) => EmployeesService.find(id).then(withName)
