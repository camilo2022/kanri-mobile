import DocumentTypesEdit from '../../../../modules/personTypes/documentTypes/Edit'
import { useRouteParams } from '../../../../navigation/params'

// `id` es el registro padre y `childId` el de tipos de documento
const DocumentTypesEditScreen = () => {
  const { id, childId, name } = useRouteParams(['id', 'childId'])
  return <DocumentTypesEdit id={childId} parentId={id} parentLabel={`Tipo de Persona: ${name ?? `#${id}`}`} />
}

export default DocumentTypesEditScreen
