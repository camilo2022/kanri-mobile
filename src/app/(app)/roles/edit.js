import RolesEdit from '../../../modules/roles/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar rol (/roles/edit). El id llega por memoria (ver navigation/params.js)
const RolesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <RolesEdit id={id} />
}

export default RolesEditScreen
