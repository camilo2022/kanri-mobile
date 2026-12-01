import DocumentTypesCreate from '../../../../modules/personTypes/documentTypes/Create'
import { useRouteParams } from '../../../../navigation/params'

const DocumentTypesCreateScreen = () => {
  const { id, name } = useRouteParams(['id'])
  // Muestra a qué registro pertenece
  return <DocumentTypesCreate parentId={id} parentLabel={`Tipo de Persona: ${name ?? `#${id}`}`} />
}

export default DocumentTypesCreateScreen
