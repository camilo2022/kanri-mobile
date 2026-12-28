import BranchesList from '../../../../../modules/customers/companies/branches/List'
import { useRouteParams } from '../../../../../navigation/params'

// Sucursales de una razón social abierta desde su cliente. `id` es la razón social y llega por memoria
const CompanyBranchesScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return id ? <BranchesList company={{ id, name }} /> : null
}

export default CompanyBranchesScreen
