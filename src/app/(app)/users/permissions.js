import UserPermissions from '../../../modules/users/UserPermissions'
import { useRouteParams } from '../../../navigation/params'

// Gestionar permisos de un usuario (/users/permissions). El id llega por memoria
const UserPermissionsScreen = () => {
  const { id } = useRouteParams(['id'])
  return <UserPermissions id={id} />
}

export default UserPermissionsScreen
