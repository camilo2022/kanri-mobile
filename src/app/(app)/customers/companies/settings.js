import CompanySettings from '../../../../modules/customers/companies/Settings'
import { useRouteParams } from '../../../../navigation/params'

// Configuración comercial de una razón social. `childId` es la razón social y llega por memoria
const CompanySettingsScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <CompanySettings id={childId} /> : null
}

export default CompanySettingsScreen
