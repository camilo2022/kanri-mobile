import TrademarkEditForm from '../../../modules/trademarks/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar marca (/trademarks/edit). El id llega por memoria (ver navigation/params.js)
const TrademarkEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <TrademarkEditForm id={id} />
}

export default TrademarkEditScreen
