import CompaniesList from '../../../../modules/customers/companies/List'
import { useRouteParams } from '../../../../navigation/params'

// Razones sociales de un cliente (/customers/companies). `id` es el cliente y llega por memoria
const CustomerCompaniesScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return id ? <CompaniesList customer={{ id, name }} /> : null
}

export default CustomerCompaniesScreen
