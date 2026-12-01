import BootTypesEdit from '../../../modules/bootTypes/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de bota (/boot_types/edit). El id llega por memoria (ver navigation/params.js)
const BootTypesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <BootTypesEdit id={id} />
}

export default BootTypesEditScreen
