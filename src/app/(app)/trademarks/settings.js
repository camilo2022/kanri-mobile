import TrademarkSettings from '../../../modules/trademarks/TrademarkSettings'
import { useRouteParams } from '../../../navigation/params'

// Configuración: tallas y validaciones regex de la marca (/trademarks/settings). El id llega por memoria
const TrademarkSettingsScreen = () => {
  const { id } = useRouteParams(['id'])
  return <TrademarkSettings id={id} />
}

export default TrademarkSettingsScreen
