import { useRouteParams } from '../../../navigation/params'
import RuleEditForm from '../../../modules/rules/Edit'

// Editar una regla (/rules/edit). El id llega por memoria (ver navigation/params.js)
const RuleEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <RuleEditForm id={id} />
}

export default RuleEditScreen
