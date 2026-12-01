import BloodTypesEdit from '../../../modules/bloodTypes/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de sangre (/blood_types/edit). El id llega por memoria (ver navigation/params.js)
const BloodTypesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <BloodTypesEdit id={id} />
}

export default BloodTypesEditScreen
