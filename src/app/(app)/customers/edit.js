import CustomerForm from '../../../modules/customers/Form'
import { useRouteParams } from '../../../navigation/params'

// Editar cliente (/customers/edit). `childId` es el cliente y llega por memoria (ver navigation/params.js)
const CustomerEditScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <CustomerForm id={childId} /> : null
}

export default CustomerEditScreen
