import Packing from '../../../modules/dispatch/Packing'
import { useRouteParams } from '../../../navigation/params'

// Empaque de una orden de despacho (/dispatch_orders/packing). El id llega por memoria (ver navigation/params.js)
const PackingScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <Packing id={id} /> : null
}

export default PackingScreen
