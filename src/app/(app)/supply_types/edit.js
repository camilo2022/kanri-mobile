import { useRouteParams } from '../../../navigation/params'
import SupplyTypeEditForm from '../../../modules/supplyTypes/Edit'

// Editar un tipo de insumo (/supply_types/edit). El id llega por memoria (ver navigation/params.js)
const SupplyTypeEdit = () => {
  const { id } = useRouteParams(['id'])
  return <SupplyTypeEditForm id={id} />
}

export default SupplyTypeEdit
