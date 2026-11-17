import { useRouteParams } from '../../../../navigation/params'
import WorkflowForm from '../../../../modules/processes/WorkflowForm'

const ProcessesSubprocessForm = () => {
  const ids = useRouteParams(['id'])
  return <WorkflowForm level="subprocess" ids={ids} editing={false} />
}

export default ProcessesSubprocessForm
