import AlertForm from '../../../modules/notificationTypes/AlertForm'
import { useRouteParams } from '../../../navigation/params'

// Configurar una alerta (/notification_types/settings). El id llega por memoria (ver navigation/params.js)
const NotificationTypeSettingsScreen = () => {
  const { id } = useRouteParams(['id'])
  return id ? <AlertForm alertId={id} /> : null
}

export default NotificationTypeSettingsScreen
