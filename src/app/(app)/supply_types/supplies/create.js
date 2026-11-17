import { useRouteParams } from '../../../../navigation/params'
import SupplyForm from '../../../../modules/supplyTypes/SupplyForm'

const SupplyCreate = () => {
  const { id } = useRouteParams(['id'])
  return <SupplyForm supplyTypeId={id} />
}

export default SupplyCreate
