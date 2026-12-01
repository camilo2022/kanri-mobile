import { useRouteParams } from '../../../../navigation/params'
import SupplyList from '../../../../modules/supplyTypes/supplies/List'

// Insumos de un tipo de insumo (/supply_types/supplies): id = tipo de insumo, name = su nombre
const Supplies = () => {
  const { id, name } = useRouteParams(['id'])
  return <SupplyList supplyTypeId={id} typeName={name} />
}

export default Supplies
