import { useRouteParams } from '../../../../navigation/params'
import SupplyForm from '../../../../modules/supplyTypes/SupplyForm'

// Editar un insumo: id = tipo de insumo, childId = insumo
const SupplyEdit = () => {
  const { id, childId } = useRouteParams(['id', 'childId'])
  return <SupplyForm supplyTypeId={id} supplyId={childId} />
}

export default SupplyEdit
