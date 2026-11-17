import { useRouteParams } from '../../../../../navigation/params'
import WorkflowSettings from '../../../../../modules/processes/WorkflowSettings'

// Configuraciones de una operación: id = proceso, childId = subproceso, grandChildId = operación
const ProcessesOperationSettings = () => {
  const ids = useRouteParams(['id', 'childId', 'grandChildId'])
  return <WorkflowSettings level="operation" ids={ids} />
}

export default ProcessesOperationSettings
