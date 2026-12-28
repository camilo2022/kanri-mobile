import OrderEdit from '../../../modules/orders/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar el despacho y la observación de un pedido (/orders/edit). El id llega por memoria (ver navigation/params.js)
const OrderEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <OrderEdit id={id} /> : null
}

export default OrderEditScreen
