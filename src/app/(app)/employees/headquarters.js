import EmployeeHeadquarters from '../../../modules/employees/Headquarters'
import { useRouteParams } from '../../../navigation/params'

// Sedes de un empleado (/employees/headquarters). El id llega por memoria (ver navigation/params.js)
const EmployeeHeadquartersScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <EmployeeHeadquarters id={id} /> : null
}

export default EmployeeHeadquartersScreen
