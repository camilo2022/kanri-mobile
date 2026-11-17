import { useRouteParams } from '../../../navigation/params'
import WorkflowList from '../../../modules/processes/WorkflowList'

// Listado de procesos
const ProcessesProcessList = () => {
  const ids = useRouteParams([])
  return <WorkflowList level="process" ids={ids} />
}

export default ProcessesProcessList
