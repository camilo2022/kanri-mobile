import { useRouteParams } from '../../../navigation/params'
import RuleForm from '../../../modules/rules/RuleForm'

// Editar una regla (/rules/edit). El id llega por memoria (ver navigation/params.js)
const RuleEdit = () => {
  const { id } = useRouteParams(['id'])
  return <RuleForm id={id} />
}

export default RuleEdit
