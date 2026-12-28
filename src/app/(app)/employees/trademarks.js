import EmployeeTrademarks from '../../../modules/employees/Trademarks'
import { useRouteParams } from '../../../navigation/params'

// Marcas de un empleado (/employees/trademarks). El id llega por memoria (ver navigation/params.js)
const EmployeeTrademarksScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <EmployeeTrademarks id={id} /> : null
}

export default EmployeeTrademarksScreen
