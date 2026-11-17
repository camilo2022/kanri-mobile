import { useRouteParams } from '../../../navigation/params'
import WorkflowForm from '../../../modules/processes/WorkflowForm'

const ProcessesProcessForm = () => {
  const ids = useRouteParams([])
  return <WorkflowForm level="process" ids={ids} editing={false} />
}

export default ProcessesProcessForm
