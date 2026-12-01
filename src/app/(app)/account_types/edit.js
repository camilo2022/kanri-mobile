import AccountTypesEdit from '../../../modules/accountTypes/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de cuenta (/account_types/edit). El id llega por memoria (ver navigation/params.js)
const AccountTypesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <AccountTypesEdit id={id} />
}

export default AccountTypesEditScreen
