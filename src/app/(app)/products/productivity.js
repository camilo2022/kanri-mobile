import ProductProductivity from '../../../modules/products/ProductProductivity'
import { useRouteParams } from '../../../navigation/params'

// Productividad de una referencia (/products/productivity). El id de la ficha técnica y la referencia llegan por memoria;
// `orderId` (opcional) la limita a una orden de producción
const ProductProductivityScreen = () => {
  const { sheetId, orderId, title } = useRouteParams(['sheetId'])
  return <ProductProductivity sheetId={sheetId} orderId={orderId ?? null} title={title} />
}

export default ProductProductivityScreen
