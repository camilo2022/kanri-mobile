import CompanyForm from '../../../../modules/customers/companies/Form'
import { useRouteParams } from '../../../../navigation/params'

// Editar razón social. `childId` es la razón social e `id` el cliente; llegan por memoria
const CompanyEditScreen = () => {
  const { id, name, childId } = useRouteParams(['childId', 'id'])
  return childId && id ? <CompanyForm customer={{ id, name }} id={childId} /> : null
}

export default CompanyEditScreen
