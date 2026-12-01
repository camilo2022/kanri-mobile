import AreasEdit from '../../../modules/areas/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar área (/areas/edit). El id llega por memoria (ver navigation/params.js)
const AreasEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <AreasEdit id={id} />
}

export default AreasEditScreen
