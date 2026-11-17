import { useRouteParams } from '../../../../navigation/params'
import WorkflowSettings from '../../../../modules/processes/WorkflowSettings'

// Configuraciones de un subproceso: id = proceso, childId = subproceso
const ProcessesSubprocessSettings = () => {
  const ids = useRouteParams(['id', 'childId'])
  return <WorkflowSettings level="subprocess" ids={ids} />
}

export default ProcessesSubprocessSettings
