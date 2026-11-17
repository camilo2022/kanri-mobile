import { useRouteParams } from '../../../../../navigation/params'
import WorkflowList from '../../../../../modules/processes/WorkflowList'

// Listado de las operaciones de un subproceso: id = proceso, childId = subproceso
const ProcessesOperationList = () => {
  const ids = useRouteParams(['id', 'childId'])
  return <WorkflowList level="operation" ids={ids} subtitle={ids.name ? `Subproceso: ${ids.name}` : undefined} />
}

export default ProcessesOperationList
