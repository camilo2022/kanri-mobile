import CollectionsEdit from '../../../modules/collections/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar colección (/collections/edit). El id llega por memoria (ver navigation/params.js)
const CollectionsEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <CollectionsEdit id={id} />
}

export default CollectionsEditScreen
