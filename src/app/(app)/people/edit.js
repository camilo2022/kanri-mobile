import PersonForm from '../../../modules/people/PersonForm'
import { useRouteParams } from '../../../navigation/params'

// Editar persona (/people/edit). El id llega por memoria (ver navigation/params.js), no por la ruta
const PersonEdit = () => {
  const { id } = useRouteParams(['id'])
  return <PersonForm id={id} />
}

export default PersonEdit
