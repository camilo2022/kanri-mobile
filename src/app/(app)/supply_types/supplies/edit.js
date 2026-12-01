import { useRouteParams } from '../../../../navigation/params'
import SupplyEditForm from '../../../../modules/supplyTypes/supplies/Edit'

// Editar un insumo: id = tipo de insumo, childId = insumo
const SupplyEdit = () => {
  const { id, childId } = useRouteParams(['id', 'childId'])
  return <SupplyEditForm supplyTypeId={id} supplyId={childId} />
}

export default SupplyEdit
