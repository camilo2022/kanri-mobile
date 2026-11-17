import { DocumentValidationForm } from '../../../../../modules/personTypes/DocumentValidations'
import { useRouteParams } from '../../../../../navigation/params'

// Nueva regla de validación del tipo de documento (/person_types/children/validations/create)
const DocumentValidationCreate = () => {
  const { childId } = useRouteParams(['childId'])
  return <DocumentValidationForm documentTypeId={childId} />
}

export default DocumentValidationCreate
