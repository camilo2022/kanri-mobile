import OrderCreate from '../../../modules/orders/Create'
import { useRouteParams } from '../../../navigation/params'

// Crear pedido (/orders/create). Desde una visita llega `visitId` por memoria (ver navigation/params.js)
const OrderCreateScreen = () => {
  const { visitId } = useRouteParams()
  return <OrderCreate visitId={visitId} />
}

export default OrderCreateScreen
