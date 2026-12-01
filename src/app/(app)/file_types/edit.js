import FileTypesEdit from '../../../modules/fileTypes/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de archivo (/file_types/edit). El id llega por memoria (ver navigation/params.js)
const FileTypesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <FileTypesEdit id={id} />
}

export default FileTypesEditScreen
