import { useRouteParams } from '../../../navigation/params'
import WorkflowForm from '../../../modules/processes/WorkflowForm'

// Editar un proceso (/processes/edit). El id llega por memoria (ver navigation/params.js)
const ProcessesProcessEdit = () => {
  const ids = useRouteParams(['id'])
  return <WorkflowForm level="process" ids={ids} editing={true} />
}

export default ProcessesProcessEdit
