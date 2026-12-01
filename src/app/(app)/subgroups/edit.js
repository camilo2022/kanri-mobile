import SubgroupsEdit from '../../../modules/subgroups/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar subgrupo (/subgroups/edit). El id llega por memoria (ver navigation/params.js)
const SubgroupsEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <SubgroupsEdit id={id} />
}

export default SubgroupsEditScreen
