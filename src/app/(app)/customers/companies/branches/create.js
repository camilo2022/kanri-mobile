import BranchForm from '../../../../../modules/customers/companies/branches/Form'
import { useRouteParams } from '../../../../../navigation/params'

// Crear sucursal. `id` es la razón social y llega por memoria
const BranchCreateScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return id ? <BranchForm company={{ id, name }} /> : null
}

export default BranchCreateScreen
