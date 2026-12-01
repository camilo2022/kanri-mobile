import SubmodulesCreate from '../../../../modules/modules/submodules/Create'
import { useRouteParams } from '../../../../navigation/params'

const SubmodulesCreateScreen = () => {
  const { id, name } = useRouteParams(['id'])
  // Muestra a qué registro pertenece
  return <SubmodulesCreate parentId={id} parentLabel={`Módulo: ${name ?? `#${id}`}`} />
}

export default SubmodulesCreateScreen
