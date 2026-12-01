import { useRouteParams } from '../../../navigation/params'
import WorkflowCreateForm from '../../../modules/processes/Create'

const ProcessesProcessForm = () => {
  const ids = useRouteParams([])
  return <WorkflowCreateForm level="process" ids={ids} />
}

export default ProcessesProcessForm
