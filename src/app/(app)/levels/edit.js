import LevelForm from '../../../modules/levels/Form'
import { useRouteParams } from '../../../navigation/params'

// Editar nivel (/levels/edit). `childId` es el registro y llega por memoria (ver navigation/params.js)
const LevelFormScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <LevelForm id={childId} /> : null
}

export default LevelFormScreen
