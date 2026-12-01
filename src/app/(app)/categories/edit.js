import CategoriesEdit from '../../../modules/categories/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar categoría (/categories/edit). El id llega por memoria (ver navigation/params.js)
const CategoriesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <CategoriesEdit id={id} />
}

export default CategoriesEditScreen
