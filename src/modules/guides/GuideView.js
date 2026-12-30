import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import EmptyState from '../../components/EmptyState'
import GuidePlayer from './GuidePlayer'
import { guideRoles } from './guides'

/** Videos de guía de un rol. */
const GuideView = ({ id }) => {
  const { user } = useAuth()
  const role = guideRoles(user).find((item) => String(item.id) === String(id))
  usePageAction(role?.title)

  if (!role) return <EmptyState icon="video" title="Aún no hay guías para tus permisos." />
  return <GuidePlayer groups={role.groups} />
}

export default GuideView
