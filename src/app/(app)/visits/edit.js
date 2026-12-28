import VisitForm from '../../../modules/visits/Form'
import { useRouteParams } from '../../../navigation/params'

// Cambiar la fecha de una visita (/visits/edit). El id llega por memoria (ver navigation/params.js)
const VisitFormScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <VisitForm id={id} /> : null
}

export default VisitFormScreen
