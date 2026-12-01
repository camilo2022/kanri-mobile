import PermissionsEdit from '../../../modules/permissions/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar permiso (/permissions/edit). El id llega por memoria (ver navigation/params.js)
const PermissionsEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <PermissionsEdit id={id} />
}

export default PermissionsEditScreen
