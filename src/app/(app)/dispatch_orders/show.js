import Show from '../../../modules/dispatch/Show'
import { useRouteParams } from '../../../navigation/params'

// Ficha de una orden de despacho (/dispatch_orders/show). El id llega por memoria (ver navigation/params.js)
const ShowScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <Show id={id} /> : null
}

export default ShowScreen
