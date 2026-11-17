import TrademarkForm from '../../../modules/trademarks/TrademarkForm'
import { useRouteParams } from '../../../navigation/params'

// Editar marca (/trademarks/edit). El id llega por memoria (ver navigation/params.js)
const TrademarkEdit = () => {
  const { id } = useRouteParams(['id'])
  return <TrademarkForm id={id} />
}

export default TrademarkEdit
