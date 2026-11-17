import EmployeeShow from '../../../modules/employees/EmployeeShow'
import { useRouteParams } from '../../../navigation/params'

// Visualizar empleado (/employees/view). El id llega por memoria (ver navigation/params.js)
const EmployeeView = () => {
  const { id } = useRouteParams(['id'])
  return <EmployeeShow id={id} />
}

export default EmployeeView
