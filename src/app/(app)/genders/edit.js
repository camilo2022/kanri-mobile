import GendersEdit from '../../../modules/genders/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar género (/genders/edit). El id llega por memoria (ver navigation/params.js)
const GendersEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <GendersEdit id={id} />
}

export default GendersEditScreen
