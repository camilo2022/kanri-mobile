import { useRouteParams } from '../../../../navigation/params'
import WorkflowCreateForm from '../../../../modules/processes/Create'

const ProcessesSubprocessForm = () => {
  const ids = useRouteParams(['id'])
  return <WorkflowCreateForm level="subprocess" ids={ids} />
}

export default ProcessesSubprocessForm
