import FileSubtypesList from '../../../../modules/fileTypes/fileSubtypes/List'
import { useRouteParams } from '../../../../navigation/params'

// Subtipos de Archivo de un registro (/file_types/children). `id` es el registro padre y llega por memoria (ver navigation/params.js)
const FileSubtypesListScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return <FileSubtypesList parentId={id} parentName={name} subtitle={`Tipo de Archivo: ${name ?? `#${id}`}`} />
}

export default FileSubtypesListScreen
