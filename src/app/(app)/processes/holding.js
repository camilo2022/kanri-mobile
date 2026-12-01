import { useRouteParams } from '../../../navigation/params'
import HoldingList from '../../../modules/processes/holding/List'

// Unidades almacenadas de un proceso de resguardo (Holding.js de la web): el proceso llega por memoria
const ProcessesHolding = () => {
  const params = useRouteParams(['processId'])
  return <HoldingList processId={params.processId} name={params.name} />
}

export default ProcessesHolding
