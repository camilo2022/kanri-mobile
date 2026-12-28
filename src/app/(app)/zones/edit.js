import ZoneForm from '../../../modules/zones/Form'
import { useRouteParams } from '../../../navigation/params'

// Editar zona (/zones/edit). `childId` es la zona y llega por memoria (ver navigation/params.js)
const ZoneEditScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <ZoneForm id={childId} /> : null
}

export default ZoneEditScreen
