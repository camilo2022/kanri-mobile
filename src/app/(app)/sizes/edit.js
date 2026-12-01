import SizesEdit from '../../../modules/sizes/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar talla (/sizes/edit). El id llega por memoria (ver navigation/params.js)
const SizesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <SizesEdit id={id} />
}

export default SizesEditScreen
