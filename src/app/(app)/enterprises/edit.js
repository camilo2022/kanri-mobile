import EnterpriseForm from '../../../modules/enterprises/Form'
import { useRouteParams } from '../../../navigation/params'

// Editar empresa (/enterprises/edit). `childId` es el registro y llega por memoria (ver navigation/params.js)
const EnterpriseFormScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <EnterpriseForm id={childId} /> : null
}

export default EnterpriseFormScreen
