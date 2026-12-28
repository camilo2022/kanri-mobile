import HeadquarterForm from '../../../../modules/headquarters/Form'
import { useRouteParams } from '../../../../navigation/params'

// Editar sede (/enterprises/headquarters/edit). `childId` es la sede; `id` y `name` son los de la empresa
const HeadquarterEditScreen = () => {
  const { id, name, childId } = useRouteParams(['childId', 'id'])
  return childId && id ? <HeadquarterForm id={childId} enterprise={{ id, name }} /> : null
}

export default HeadquarterEditScreen
