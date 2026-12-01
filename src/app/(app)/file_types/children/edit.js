import FileSubtypesEdit from '../../../../modules/fileTypes/fileSubtypes/Edit'
import { useRouteParams } from '../../../../navigation/params'

// `id` es el registro padre y `childId` el de subtipos de archivo
const FileSubtypesEditScreen = () => {
  const { id, childId, name } = useRouteParams(['id', 'childId'])
  return <FileSubtypesEdit id={childId} parentId={id} parentLabel={`Tipo de Archivo: ${name ?? `#${id}`}`} />
}

export default FileSubtypesEditScreen
