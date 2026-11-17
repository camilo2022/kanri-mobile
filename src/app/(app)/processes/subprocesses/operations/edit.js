import { useRouteParams } from '../../../../../navigation/params'
import WorkflowForm from '../../../../../modules/processes/WorkflowForm'

// Editar una operación: id = proceso, childId = subproceso, grandChildId = operación
const ProcessesOperationEdit = () => {
  const ids = useRouteParams(['id', 'childId', 'grandChildId'])
  return <WorkflowForm level="operation" ids={ids} editing={true} />
}

export default ProcessesOperationEdit
