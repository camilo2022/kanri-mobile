import { useRouteParams } from '../../../../navigation/params'
import WorkflowForm from '../../../../modules/processes/WorkflowForm'

// Editar un subproceso: id = proceso, childId = subproceso
const ProcessesSubprocessEdit = () => {
  const ids = useRouteParams(['id', 'childId'])
  return <WorkflowForm level="subprocess" ids={ids} editing={true} />
}

export default ProcessesSubprocessEdit
