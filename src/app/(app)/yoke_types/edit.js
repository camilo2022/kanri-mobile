import YokeTypesEdit from '../../../modules/yokeTypes/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de cotilla (/yoke_types/edit). El id llega por memoria (ver navigation/params.js)
const YokeTypesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <YokeTypesEdit id={id} />
}

export default YokeTypesEditScreen
