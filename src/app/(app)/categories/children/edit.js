import SubcategoriesEdit from '../../../../modules/categories/subcategories/Edit'
import { useRouteParams } from '../../../../navigation/params'

// `id` es el registro padre y `childId` el de subcategorías
const SubcategoriesEditScreen = () => {
  const { id, childId, name } = useRouteParams(['id', 'childId'])
  return <SubcategoriesEdit id={childId} parentId={id} parentLabel={`Categoría: ${name ?? `#${id}`}`} />
}

export default SubcategoriesEditScreen
