import { useRouteParams } from '../../../navigation/params'
import WorkflowEditForm from '../../../modules/processes/Edit'

// Editar un proceso (/processes/edit). El id llega por memoria (ver navigation/params.js)
const ProcessesProcessEdit = () => {
  const ids = useRouteParams(['id'])
  return <WorkflowEditForm level="process" ids={ids} />
}

export default ProcessesProcessEdit
