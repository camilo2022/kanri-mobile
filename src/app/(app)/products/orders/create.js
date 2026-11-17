import ProductionOrderForm from '../../../../modules/productionOrders/form/ProductionOrderForm'
import { useRouteParams } from '../../../../navigation/params'

// Crear una orden de producción del producto (/products/orders/create). El id del producto llega por memoria
const ProductionOrderCreate = () => {
  const { id } = useRouteParams(['id'])
  return <ProductionOrderForm productId={id} />
}

export default ProductionOrderCreate
