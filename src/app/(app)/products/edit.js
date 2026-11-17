import ProductForm from '../../../modules/products/ProductForm'
import { useRouteParams } from '../../../navigation/params'

// Editar un producto (/products/edit). El id llega por memoria (ver navigation/params.js), no por la ruta
const ProductEdit = () => {
  const { id } = useRouteParams(['id'])
  return <ProductForm id={id} />
}

export default ProductEdit
