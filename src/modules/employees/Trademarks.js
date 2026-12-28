import AssignList from '../../components/AssignList'
import { useAuth } from '../../context/AuthContext'
import EmployeeZoningService from '../../services/employeeZoning.service'
import TrademarksService from '../../services/trademarks.service'
import { canAny } from '../../utils/listPermissions'
import { TRADEMARK_LISTS } from '../budgets/budget'
import { findEmployee, withName } from './employee'

/** Marcas de un empleado (employees/Trademarks.js de la web). */
const toOption = (trademark) => ({ key: `trademark-${trademark.id}`, id: trademark.id, label: trademark.name, detail: trademark.description })

const loadTrademarks = () => TrademarksService.all({ with_trashed: false, column: 'name', dir: 'asc' }).then((response) => (response.data?.trademarks ?? []).map(toOption))
const assignedOf = (employee) => (employee.trademarks ?? []).map(toOption)

const EmployeeTrademarks = ({ id }) => {
  const { can } = useAuth()
  const canList = canAny(can, TRADEMARK_LISTS)
  return (
    <AssignList
      action="Marcas del empleado"
      parent="Empleado"
      title="Marcas"
      hint={canList ? undefined : 'Necesitas el permiso de listar marcas para asignar otras: aquí solo ves las que ya tiene.'}
      find={() => findEmployee(id)}
      itemKey="employee"
      load={canList ? loadTrademarks : null}
      assignedOf={assignedOf}
      assign={(trademark) => EmployeeZoningService.assignTrademark(id, trademark.id).then(withName)}
      remove={(trademark) => EmployeeZoningService.removeTrademark(id, trademark.id).then(withName)}
      canAssign={can('employees.trademark.assign')}
      canRemove={can('employees.trademark.remove')}
    />
  )
}

export default EmployeeTrademarks
