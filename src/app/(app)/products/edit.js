import ProductEditForm from '../../../modules/products/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar un producto (/products/edit). El id llega por memoria (ver navigation/params.js), no por la ruta
const ProductEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <ProductEditForm id={id} />
}

export default ProductEditScreen
