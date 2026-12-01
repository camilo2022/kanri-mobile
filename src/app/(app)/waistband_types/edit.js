import WaistbandTypesEdit from '../../../modules/waistbandTypes/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de pretina (/waistband_types/edit). El id llega por memoria (ver navigation/params.js)
const WaistbandTypesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <WaistbandTypesEdit id={id} />
}

export default WaistbandTypesEditScreen
