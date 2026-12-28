import OrderShow from '../../../modules/orders/Show'
import { useRouteParams } from '../../../navigation/params'

// Ficha de un pedido (/orders/show). El id llega por memoria (ver navigation/params.js)
const OrderShowScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <OrderShow id={id} /> : null
}

export default OrderShowScreen
