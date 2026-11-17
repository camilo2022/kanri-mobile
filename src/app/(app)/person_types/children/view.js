import { DocumentValidationsScreen } from '../../../../modules/personTypes/DocumentValidations'
import { useRouteParams } from '../../../../navigation/params'

// Reglas de validación de un tipo de documento (/person_types/children/view). `id` es el tipo de persona
// y `childId` el tipo de documento; llegan por memoria (ver navigation/params.js)
const DocumentValidationsPage = () => {
  const { id, childId } = useRouteParams(['id', 'childId'])
  return <DocumentValidationsScreen personTypeId={id} documentTypeId={childId} />
}

export default DocumentValidationsPage
