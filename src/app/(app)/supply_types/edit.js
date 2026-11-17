import { useRouteParams } from '../../../navigation/params'
import SupplyTypeForm from '../../../modules/supplyTypes/SupplyTypeForm'

// Editar un tipo de insumo (/supply_types/edit). El id llega por memoria (ver navigation/params.js)
const SupplyTypeEdit = () => {
  const { id } = useRouteParams(['id'])
  return <SupplyTypeForm id={id} />
}

export default SupplyTypeEdit
