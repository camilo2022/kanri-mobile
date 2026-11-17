import BankSettings from '../../../modules/banks/BankSettings'
import { useRouteParams } from '../../../navigation/params'

// Configuración de un banco: tipos de cuenta y su regla (/banks/settings). El id llega por memoria
const BankSettingsScreen = () => {
  const { id } = useRouteParams(['id'])
  return <BankSettings id={id} />
}

export default BankSettingsScreen
