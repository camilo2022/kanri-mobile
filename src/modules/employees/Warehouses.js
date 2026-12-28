import { useRef } from 'react'
import AssignList from '../../components/AssignList'
import { useAuth } from '../../context/AuthContext'
import EmployeeZoningService from '../../services/employeeZoning.service'
import WarehousesService from '../../services/warehouses.service'
import { findEmployee, withName } from './employee'

/** Bodegas de un empleado (employees/Warehouses.js de la web): el backend solo acepta las de sus sedes. */
const toOption = (warehouse) => ({
  key: `warehouse-${warehouse.id}`,
  id: warehouse.id,
  label: [warehouse.settings?.code, warehouse.name].filter(Boolean).join(' - '),
  detail: warehouse.description,
})

const assignedOf = (employee) => (employee.warehouses ?? []).map(toOption)

const EmployeeWarehouses = ({ id }) => {
  const { can } = useAuth()
  const canList = can('warehouses.all')
  // Las opciones salen de las sedes del empleado: la lista espera la misma consulta del registro
  const request = useRef(null)

  const find = () => {
    request.current = findEmployee(id)
    return request.current
  }
  const load = async () => {
    const response = await request.current
    const headquarters = (response.data?.employee?.headquarters ?? []).map((headquarter) => headquarter.id)
    if (!headquarters.length) return []
    const { data } = await WarehousesService.all({ with_trashed: false, column: 'name', dir: 'asc' })
    return (data?.warehouses ?? []).filter((warehouse) => warehouse.headquarters?.some((headquarter) => headquarters.includes(headquarter.id))).map(toOption)
  }

  return (
    <AssignList
      action="Bodegas del empleado"
      parent="Empleado"
      title="Bodegas"
      hint={canList ? 'Solo salen las bodegas de sus sedes: si no sale ninguna, asígnale primero una sede.' : 'Necesitas el permiso de listar bodegas para asignar otras: aquí solo ves las que ya tiene.'}
      find={find}
      itemKey="employee"
      load={canList ? load : null}
      assignedOf={assignedOf}
      assign={(warehouse) => EmployeeZoningService.assignWarehouse(id, warehouse.id).then(withName)}
      remove={(warehouse) => EmployeeZoningService.removeWarehouse(id, warehouse.id).then(withName)}
      canAssign={can('employees.warehouse.assign')}
      canRemove={can('employees.warehouse.remove')}
    />
  )
}

export default EmployeeWarehouses
