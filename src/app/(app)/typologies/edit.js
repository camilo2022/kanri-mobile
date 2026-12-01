import TypologyEditForm from '../../../modules/typologies/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipología (/typologies/edit). El id llega por memoria (ver navigation/params.js)
const TypologyEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <TypologyEditForm typologyId={id} />
}

export default TypologyEditScreen
