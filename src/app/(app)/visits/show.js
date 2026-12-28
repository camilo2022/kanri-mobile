import VisitShow from '../../../modules/visits/Show'
import { useRouteParams } from '../../../navigation/params'

// Ficha de una visita (/visits/show). El id llega por memoria (ver navigation/params.js)
const VisitShowScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <VisitShow id={id} /> : null
}

export default VisitShowScreen
