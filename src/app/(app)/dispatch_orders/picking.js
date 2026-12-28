import Picking from '../../../modules/dispatch/Picking'
import { useRouteParams } from '../../../navigation/params'

// Alistamiento de una orden de despacho (/dispatch_orders/picking). El id llega por memoria (ver navigation/params.js)
const PickingScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <Picking id={id} /> : null
}

export default PickingScreen
