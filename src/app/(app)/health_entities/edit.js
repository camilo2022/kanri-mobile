import HealthEntitiesEdit from '../../../modules/healthEntities/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar entidad de salud (/health_entities/edit). El id llega por memoria (ver navigation/params.js)
const HealthEntitiesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <HealthEntitiesEdit id={id} />
}

export default HealthEntitiesEditScreen
