import { useRouteParams } from '../../../../../navigation/params'
import WorkflowForm from '../../../../../modules/processes/WorkflowForm'

const ProcessesOperationForm = () => {
  const ids = useRouteParams(['id', 'childId'])
  return <WorkflowForm level="operation" ids={ids} editing={false} />
}

export default ProcessesOperationForm
