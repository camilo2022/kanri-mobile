import SubmodulesList from '../../../../modules/modules/submodules/List'
import { useRouteParams } from '../../../../navigation/params'

// Submódulos de un registro (/modules/children). `id` es el registro padre y llega por memoria (ver navigation/params.js)
const SubmodulesListScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return <SubmodulesList parentId={id} parentName={name} subtitle={`Módulo: ${name ?? `#${id}`}`} />
}

export default SubmodulesListScreen
