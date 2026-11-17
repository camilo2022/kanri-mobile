import { useRouteParams } from '../../navigation/params'
import AuditTimelineScreen from '../../modules/audits/AuditTimelineScreen'

// Historial de cambios de un registro. Lo abre `open(router, '/audit_timeline', { path: '/users', id, title })`
const AuditTimeline = () => {
  const params = useRouteParams(['path', 'id'])
  if (!params.path || !params.id) return null
  return <AuditTimelineScreen path={params.path} id={params.id} title={params.title} />
}

export default AuditTimeline
