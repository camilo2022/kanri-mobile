import ProductionOrderList from '../../../../modules/productionOrders/ProductionOrderList'
import { useRouteParams } from '../../../../navigation/params'

// Órdenes de producción de un producto (/products/orders). El id del producto llega por memoria
const ProductOrders = () => {
  const { id } = useRouteParams(['id'])
  return <ProductionOrderList productId={id} />
}

export default ProductOrders
