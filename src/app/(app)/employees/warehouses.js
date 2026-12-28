import EmployeeWarehouses from '../../../modules/employees/Warehouses'
import { useRouteParams } from '../../../navigation/params'

// Bodegas de un empleado (/employees/warehouses). El id llega por memoria (ver navigation/params.js)
const EmployeeWarehousesScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <EmployeeWarehouses id={id} /> : null
}

export default EmployeeWarehousesScreen
