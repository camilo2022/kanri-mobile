import EmployeeForm from '../../../modules/employees/EmployeeForm'
import { useRouteParams } from '../../../navigation/params'

// Editar empleado (/employees/edit). El id llega por memoria (ver navigation/params.js)
const EmployeeEdit = () => {
  const { id } = useRouteParams(['id'])
  return <EmployeeForm id={id} />
}

export default EmployeeEdit
