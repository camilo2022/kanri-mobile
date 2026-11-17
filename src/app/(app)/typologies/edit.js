import TypologyForm from '../../../modules/typologies/TypologyForm'
import { useRouteParams } from '../../../navigation/params'

// Editar tipología (/typologies/edit). El id llega por memoria (ver navigation/params.js)
const TypologyEdit = () => {
  const { id } = useRouteParams(['id'])
  return <TypologyForm typologyId={id} />
}

export default TypologyEdit
