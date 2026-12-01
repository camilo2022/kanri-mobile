import PersonTypesEdit from '../../../modules/personTypes/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de persona (/person_types/edit). El id llega por memoria (ver navigation/params.js)
const PersonTypesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <PersonTypesEdit id={id} />
}

export default PersonTypesEditScreen
