import UserProcesses from '../../../modules/users/UserProcesses'
import { useRouteParams } from '../../../navigation/params'

// Gestionar procesos de un usuario (/users/processes). El id llega por memoria
const UserProcessesScreen = () => {
  const { id } = useRouteParams(['id'])
  return <UserProcesses id={id} />
}

export default UserProcessesScreen
