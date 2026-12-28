import EmployeeBranches from '../../../modules/employees/Branches'
import { useRouteParams } from '../../../navigation/params'

// Sucursales a cargo de un empleado (/employees/branches). El id llega por memoria (ver navigation/params.js)
const EmployeeBranchesScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <EmployeeBranches id={id} /> : null
}

export default EmployeeBranchesScreen
