import EmployeeZoning from '../../../modules/employees/Zoning'
import { useRouteParams } from '../../../navigation/params'

// Zonas y subzonas de un empleado (/employees/zoning). El id llega por memoria (ver navigation/params.js)
const EmployeeZoningScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <EmployeeZoning id={id} /> : null
}

export default EmployeeZoningScreen
