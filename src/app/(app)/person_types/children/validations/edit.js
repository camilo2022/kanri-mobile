import { DocumentValidationForm } from '../../../../../modules/personTypes/DocumentValidations'
import { useRouteParams } from '../../../../../navigation/params'

// Editar una regla de validación (/person_types/children/validations/edit). `childId` es el tipo de documento
// y `grandChildId` la regla; llegan por memoria (ver navigation/params.js)
const DocumentValidationEdit = () => {
  const { childId, grandChildId } = useRouteParams(['childId', 'grandChildId'])
  return <DocumentValidationForm documentTypeId={childId} ruleId={grandChildId} />
}

export default DocumentValidationEdit
