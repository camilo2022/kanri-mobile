import Cities from '../../../modules/zones/Cities'
import ZonesService from '../../../services/zones.service'
import { useRouteParams } from '../../../navigation/params'

// Ciudades y vendedores de una zona (/zones/cities). `childId` es la zona y llega por memoria
const ZoneCitiesScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <Cities id={childId} zoneId={childId} service={ZonesService} itemKey="zone" perm="zones." label="Zona" /> : null
}

export default ZoneCitiesScreen
