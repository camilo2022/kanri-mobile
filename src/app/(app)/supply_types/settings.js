import { useRouteParams } from '../../../navigation/params'
import SupplyTypeSettings from '../../../modules/supplyTypes/SupplyTypeSettings'

const SupplyTypeSettingsScreen = () => {
  const { id } = useRouteParams(['id'])
  return <SupplyTypeSettings id={id} />
}

export default SupplyTypeSettingsScreen
