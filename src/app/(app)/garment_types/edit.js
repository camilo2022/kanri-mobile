import GarmentTypesEdit from '../../../modules/garmentTypes/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de prenda (/garment_types/edit). El id llega por memoria (ver navigation/params.js)
const GarmentTypesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <GarmentTypesEdit id={id} />
}

export default GarmentTypesEditScreen
