import RiskManagersEdit from '../../../modules/riskManagers/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar administradora de riesgos (/risk_managers/edit). El id llega por memoria (ver navigation/params.js)
const RiskManagersEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <RiskManagersEdit id={id} />
}

export default RiskManagersEditScreen
