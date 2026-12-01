import { useRouteParams } from '../../../../navigation/params'
import WorkflowEditForm from '../../../../modules/processes/Edit'

// Editar un subproceso: id = proceso, childId = subproceso
const ProcessesSubprocessEdit = () => {
  const ids = useRouteParams(['id', 'childId'])
  return <WorkflowEditForm level="subprocess" ids={ids} />
}

export default ProcessesSubprocessEdit
