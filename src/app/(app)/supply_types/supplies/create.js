import { useRouteParams } from '../../../../navigation/params'
import SupplyCreateForm from '../../../../modules/supplyTypes/supplies/Create'

const SupplyCreate = () => {
  const { id } = useRouteParams(['id'])
  return <SupplyCreateForm supplyTypeId={id} />
}

export default SupplyCreate
