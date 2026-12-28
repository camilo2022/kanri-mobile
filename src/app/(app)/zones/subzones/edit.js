import SubzoneForm from '../../../../modules/zones/subzones/Form'
import { useRouteParams } from '../../../../navigation/params'

// Editar subzona (/zones/subzones/edit). `id` es la zona y `childId` la subzona; llegan por memoria
const SubzoneEditScreen = () => {
  const { id, name, childId } = useRouteParams(['id', 'childId'])
  return childId ? <SubzoneForm zoneId={id} zoneName={name} id={childId} /> : null
}

export default SubzoneEditScreen
