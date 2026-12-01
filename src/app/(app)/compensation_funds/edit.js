import CompensationFundsEdit from '../../../modules/compensationFunds/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar caja de compensación (/compensation_funds/edit). El id llega por memoria (ver navigation/params.js)
const CompensationFundsEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <CompensationFundsEdit id={id} />
}

export default CompensationFundsEditScreen
