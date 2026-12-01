import { useRouteParams } from '../../../../../navigation/params'
import WorkflowEditForm from '../../../../../modules/processes/Edit'

// Editar una operación: id = proceso, childId = subproceso, grandChildId = operación
const ProcessesOperationEdit = () => {
  const ids = useRouteParams(['id', 'childId', 'grandChildId'])
  return <WorkflowEditForm level="operation" ids={ids} />
}

export default ProcessesOperationEdit
