import ProductShow from '../../../modules/products/ProductShow'
import { useRouteParams } from '../../../navigation/params'

// Ver un producto, solo lectura (/products/view). El id (y la fila del listado, con su ficha técnica) llegan por memoria
const ProductView = () => {
  const { id, product } = useRouteParams(['id'])
  return <ProductShow id={id} product={product} />
}

export default ProductView
