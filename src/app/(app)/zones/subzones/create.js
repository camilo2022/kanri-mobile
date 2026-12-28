import SubzoneForm from '../../../../modules/zones/subzones/Form'
import { useRouteParams } from '../../../../navigation/params'

// Crear subzona (/zones/subzones/create). `id` es la zona y llega por memoria
const SubzoneCreateScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return id ? <SubzoneForm zoneId={id} zoneName={name} /> : null
}

export default SubzoneCreateScreen
