import { View } from 'react-native'
import { useRouter } from 'expo-router'
import EmptyState from './EmptyState'

// Pantalla para rutas que todavía no existen en el celular
const NotAvailable = () => {
  const router = useRouter()
  return (
    <View style={{ flex: 1, justifyContent: 'center' }}>
      <EmptyState
        icon="tool"
        tint="amber"
        title="Todavía no disponible en el celular"
        text="Este módulo se está migrando. Por ahora puedes usarlo desde el computador."
        actionLabel="Ir al inicio"
        onAction={() => router.replace('/')}
      />
    </View>
  )
}

export default NotAvailable
