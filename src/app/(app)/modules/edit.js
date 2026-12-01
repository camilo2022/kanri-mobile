import ModulesEdit from '../../../modules/modules/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar módulo (/modules/edit). El id llega por memoria (ver navigation/params.js)
const ModulesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <ModulesEdit id={id} />
}

export default ModulesEditScreen
