import SubmodulesEdit from '../../../../modules/modules/submodules/Edit'
import { useRouteParams } from '../../../../navigation/params'

// `id` es el registro padre y `childId` el de submódulos
const SubmodulesEditScreen = () => {
  const { id, childId, name } = useRouteParams(['id', 'childId'])
  return <SubmodulesEdit id={childId} parentId={id} parentLabel={`Módulo: ${name ?? `#${id}`}`} />
}

export default SubmodulesEditScreen
