import ProductionOrderForm from '../../../../modules/productionOrders/form/ProductionOrderForm'
import { useRouteParams } from '../../../../navigation/params'

// Editar una orden de producción (/products/orders/edit). `id` = producto y `orderId` = orden, llegan por memoria
const ProductionOrderEdit = () => {
  const { id, orderId } = useRouteParams(['id', 'orderId'])
  return <ProductionOrderForm productId={id} orderId={orderId} />
}

export default ProductionOrderEdit
