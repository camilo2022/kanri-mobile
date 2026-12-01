import { useRouteParams } from '../../../../navigation/params'
import WorkflowList from '../../../../modules/processes/List'

// Listado de los subprocesos de un proceso (/processes/subprocesses). El id del proceso llega por memoria
const ProcessesSubprocessList = () => {
  const ids = useRouteParams(['id'])
  return <WorkflowList level="subprocess" ids={ids} subtitle={ids.name ? `Proceso: ${ids.name}` : undefined} />
}

export default ProcessesSubprocessList
