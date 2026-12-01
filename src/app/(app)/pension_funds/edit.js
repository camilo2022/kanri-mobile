import PensionFundsEdit from '../../../modules/pensionFunds/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar fondo de pensión (/pension_funds/edit). El id llega por memoria (ver navigation/params.js)
const PensionFundsEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <PensionFundsEdit id={id} />
}

export default PensionFundsEditScreen
