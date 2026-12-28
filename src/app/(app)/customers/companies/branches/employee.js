import BranchEmployee from '../../../../../modules/customers/companies/branches/Employee'
import { useRouteParams } from '../../../../../navigation/params'

// Impulsadora a cargo de una sucursal. `childId` es la sucursal y llega por memoria
const BranchEmployeeScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <BranchEmployee id={childId} /> : null
}

export default BranchEmployeeScreen
