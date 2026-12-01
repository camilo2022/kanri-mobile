import EmployeeEditForm from '../../../modules/employees/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar empleado (/employees/edit). El id llega por memoria (ver navigation/params.js)
const EmployeeEdit = () => {
  const { id } = useRouteParams(['id'])
  return <EmployeeEditForm id={id} />
}

export default EmployeeEdit
