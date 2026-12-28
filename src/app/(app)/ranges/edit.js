import RangeForm from '../../../modules/ranges/Form'
import { useRouteParams } from '../../../navigation/params'

// Editar rango (/ranges/edit). `childId` es el registro y llega por memoria (ver navigation/params.js)
const RangeFormScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <RangeForm id={childId} /> : null
}

export default RangeFormScreen
