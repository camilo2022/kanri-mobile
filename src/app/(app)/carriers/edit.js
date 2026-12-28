import CarrierForm from '../../../modules/carriers/Form'
import { useRouteParams } from '../../../navigation/params'

// El id llega por memoria (ver navigation/params.js)
const CarrierEditScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <CarrierForm id={childId} /> : null
}

export default CarrierEditScreen
