import CompanyForm from '../../../../modules/customers/companies/Form'
import { useRouteParams } from '../../../../navigation/params'

// Crear razón social. `id` es el cliente y llega por memoria
const CompanyCreateScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return id ? <CompanyForm customer={{ id, name }} /> : null
}

export default CompanyCreateScreen
