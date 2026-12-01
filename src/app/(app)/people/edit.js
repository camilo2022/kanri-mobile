import PersonEditForm from '../../../modules/people/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar persona (/people/edit). El id llega por memoria (ver navigation/params.js), no por la ruta
const PersonEdit = () => {
  const { id } = useRouteParams(['id'])
  return <PersonEditForm id={id} />
}

export default PersonEdit
