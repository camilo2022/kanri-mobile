import GroupsEdit from '../../../modules/groups/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar grupo (/groups/edit). El id llega por memoria (ver navigation/params.js)
const GroupsEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <GroupsEdit id={id} />
}

export default GroupsEditScreen
