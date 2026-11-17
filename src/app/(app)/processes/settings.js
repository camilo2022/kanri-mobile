import { useRouteParams } from '../../../navigation/params'
import WorkflowSettings from '../../../modules/processes/WorkflowSettings'

const ProcessesProcessSettings = () => {
  const ids = useRouteParams(['id'])
  return <WorkflowSettings level="process" ids={ids} />
}

export default ProcessesProcessSettings
