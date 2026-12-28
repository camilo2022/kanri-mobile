import BranchForm from '../../../../../modules/customers/companies/branches/Form'
import { useRouteParams } from '../../../../../navigation/params'

// Editar sucursal. `childId` es la sucursal e `id` la razón social (desde el mapa no llega); llegan por memoria
const BranchEditScreen = () => {
  const { id, name, childId } = useRouteParams(['childId'])
  return childId ? <BranchForm company={id ? { id, name } : undefined} id={childId} /> : null
}

export default BranchEditScreen
