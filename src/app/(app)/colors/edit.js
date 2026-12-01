import ColorsEdit from '../../../modules/colors/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar color (/colors/edit). El id llega por memoria (ver navigation/params.js)
const ColorsEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <ColorsEdit id={id} />
}

export default ColorsEditScreen
