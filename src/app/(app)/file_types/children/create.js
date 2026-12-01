import FileSubtypesCreate from '../../../../modules/fileTypes/fileSubtypes/Create'
import { useRouteParams } from '../../../../navigation/params'

const FileSubtypesCreateScreen = () => {
  const { id, name } = useRouteParams(['id'])
  // Muestra a qué registro pertenece
  return <FileSubtypesCreate parentId={id} parentLabel={`Tipo de Archivo: ${name ?? `#${id}`}`} />
}

export default FileSubtypesCreateScreen
