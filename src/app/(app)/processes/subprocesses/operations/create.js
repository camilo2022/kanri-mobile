import { useRouteParams } from '../../../../../navigation/params'
import WorkflowCreateForm from '../../../../../modules/processes/Create'

const ProcessesOperationForm = () => {
  const ids = useRouteParams(['id', 'childId'])
  return <WorkflowCreateForm level="operation" ids={ids} />
}

export default ProcessesOperationForm
