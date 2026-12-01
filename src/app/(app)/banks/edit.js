import BanksEdit from '../../../modules/banks/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar banco (/banks/edit). El id llega por memoria (ver navigation/params.js)
const BanksEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <BanksEdit id={id} />
}

export default BanksEditScreen
