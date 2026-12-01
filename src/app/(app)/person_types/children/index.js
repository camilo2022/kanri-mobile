import DocumentTypesList from '../../../../modules/personTypes/documentTypes/List'
import { useRouteParams } from '../../../../navigation/params'

// Tipos de Documento de un registro (/person_types/children). `id` es el registro padre y llega por memoria (ver navigation/params.js)
const DocumentTypesListScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return <DocumentTypesList parentId={id} parentName={name} subtitle={`Tipo de Persona: ${name ?? `#${id}`}`} />
}

export default DocumentTypesListScreen
