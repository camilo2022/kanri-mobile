import SubcategoriesCreate from '../../../../modules/categories/subcategories/Create'
import { useRouteParams } from '../../../../navigation/params'

const SubcategoriesCreateScreen = () => {
  const { id, name } = useRouteParams(['id'])
  // Muestra a qué registro pertenece
  return <SubcategoriesCreate parentId={id} parentLabel={`Categoría: ${name ?? `#${id}`}`} />
}

export default SubcategoriesCreateScreen
