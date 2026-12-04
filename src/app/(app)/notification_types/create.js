import AlertForm from '../../../modules/notificationTypes/AlertForm'
import { useRouteParams } from '../../../navigation/params'

// Crear una alerta de un evento (/notification_types/create). La clave del evento llega por memoria (ver navigation/params.js)
const NotificationTypeCreateScreen = () => {
  const { eventKey } = useRouteParams(['eventKey'])
  return eventKey ? <AlertForm eventKey={eventKey} /> : null
}

export default NotificationTypeCreateScreen
