import { ScrollView } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import { open } from '../../navigation/params'
import { NAV_SPACE } from '../../theme/layout'
import EmptyState from '../../components/EmptyState'
import ListRow from '../../components/ListRow'
import PageCard from '../../components/PageCard'
import Reveal from '../../components/Reveal'
import StatusPill from '../../components/StatusPill'
import { guideRoles, videosLabel } from './guides'

/**
 * Guías: los roles del usuario que tienen videos de ayuda. En la web cada rol se despliega con el reproductor adentro;
 * en el celular se abre en su propia pantalla, con el video fijo arriba y la lista debajo.
 */
const scroll = { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 32 + NAV_SPACE, gap: 12 }

const GuidesScreen = () => {
  const router = useRouter()
  const { user } = useAuth()
  const roles = guideRoles(user)

  return (
    <ScrollView contentContainerStyle={scroll} showsVerticalScrollIndicator={false}>
      {roles.length === 0 ? (
        <PageCard>
          <EmptyState icon="video" title="Aún no hay guías para tus permisos." />
        </PageCard>
      ) : (
        roles.map((role, index) => (
          <Reveal key={role.id} index={index}>
            <ListRow
              icon="play-circle"
              tint="navy"
              title={role.title}
              subtitle={role.description}
              right={<StatusPill label={videosLabel(role.total)} tone="info" dot={false} />}
              onPress={() => open(router, '/guides/view', { id: role.id })}
            />
          </Reveal>
        ))
      )}
    </ScrollView>
  )
}

export default GuidesScreen
