import SubcategoriesList from '../../../../modules/categories/subcategories/List'
import { useRouteParams } from '../../../../navigation/params'

// Subcategorías de un registro (/categories/children). `id` es el registro padre y llega por memoria (ver navigation/params.js)
const SubcategoriesListScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return <SubcategoriesList parentId={id} parentName={name} subtitle={`Categoría: ${name ?? `#${id}`}`} />
}

export default SubcategoriesListScreen
