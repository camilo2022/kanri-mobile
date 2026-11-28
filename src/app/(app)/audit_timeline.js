import { useRouteParams } from '../../navigation/params'
import AuditTimelineScreen from '../../modules/audits/AuditTimelineScreen'

// Historial de cambios de un registro. Lo abre `open(router, '/audit_timeline', { path: '/users', permission: 'users.audit', id, title })`
const AuditTimeline = () => {
  const params = useRouteParams(['path', 'id'])
  if (!params.path || !params.id) return null
  return <AuditTimelineScreen path={params.path} permission={params.permission} id={params.id} title={params.title} />
}

export default AuditTimeline
