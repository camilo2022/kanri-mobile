import { View } from 'react-native'
import { useTheme } from '../../../theme/ThemeContext'
import EmptyState from '../../../components/EmptyState'
import TabHeader from '../../../components/TabHeader'

/**
 * Chat IA (la pestaña que antes era el Dashboard; la ruta sigue siendo /dashboard): aquí irá un agente de inteligencia artificial
 * que asesore, ayude y analice. Se implementará más adelante; por ahora solo avisa que viene en camino.
 */
const Dashboard = () => {
  const { theme } = useTheme()
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <TabHeader title="Chat IA" subtitle="Tu asistente de inteligencia artificial" />
      <EmptyState icon="message-circle" title="Próximamente" text="Pronto podrás preguntarle a un asistente de inteligencia artificial que te ayude y analice tu información." />
    </View>
  )
}

export default Dashboard
