import SubzonesList from '../../../../modules/zones/subzones/List'
import { useRouteParams } from '../../../../navigation/params'

// Subzonas de una zona (/zones/subzones). `id` es la zona y llega por memoria (ver navigation/params.js)
const SubzonesScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return id ? <SubzonesList zoneId={id} zoneName={name} /> : null
}

export default SubzonesScreen
