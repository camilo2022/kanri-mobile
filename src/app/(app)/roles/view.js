import RolePermissionsView from '../../../components/crud/RolePermissionsView'
import { useRouteParams } from '../../../navigation/params'

// "Visualizar" del rol: sus permisos en solo lectura
const RoleView = () => {
  const { id } = useRouteParams(['id'])
  return <RolePermissionsView id={id} />
}

export default RoleView
