import UserEditForm from '../../../modules/users/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar usuario (/users/edit). El id llega por memoria (ver navigation/params.js), no por la ruta
const UserEdit = () => {
  const { id } = useRouteParams(['id'])
  return <UserEditForm id={id} />
}

export default UserEdit
