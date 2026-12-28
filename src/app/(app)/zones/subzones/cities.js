import Cities from '../../../../modules/zones/Cities'
import SubzonesService from '../../../../services/subzones.service'
import { useRouteParams } from '../../../../navigation/params'

// Ciudades y vendedores de una subzona (/zones/subzones/cities). `childId` es la subzona e `id` su zona; llegan por memoria
const SubzoneCitiesScreen = () => {
  const { id, childId } = useRouteParams(['id', 'childId'])
  return childId ? <Cities id={childId} zoneId={id} service={SubzonesService} itemKey="subzone" perm="subzones." label="Subzona" /> : null
}

export default SubzoneCitiesScreen
