import UserForm from '../../../modules/users/UserForm'
import { useRouteParams } from '../../../navigation/params'

// Editar usuario (/users/edit). El id llega por memoria (ver navigation/params.js), no por la ruta
const UserEdit = () => {
  const { id } = useRouteParams(['id'])
  return <UserForm id={id} />
}

export default UserEdit
