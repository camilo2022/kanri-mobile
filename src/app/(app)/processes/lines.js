import { useRouteParams } from '../../../navigation/params'
import ProcessLinesScreen from '../../../modules/processes/ProcessLinesScreen'

// Líneas de proceso (Graph.js de la web): de todos los procesos, o de uno si llega `processId` por memoria
const ProcessesLines = () => {
  const params = useRouteParams([])
  return <ProcessLinesScreen processId={params.processId} name={params.name} />
}

export default ProcessesLines
