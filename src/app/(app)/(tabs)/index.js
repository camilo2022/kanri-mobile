import { useEffect, useRef } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../../context/AuthContext'
import { useToast } from '../../../context/ToastContext'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import Avatar from '../../../components/Avatar'
import EmptyState from '../../../components/EmptyState'
import HeroCard, { HeroChip, HeroText } from '../../../components/HeroCard'
import ListRow from '../../../components/ListRow'
import PageCard from '../../../components/PageCard'
import QuickTile from '../../../components/QuickTile'
import Reveal from '../../../components/Reveal'
import SectionTitle from '../../../components/SectionTitle'
import TabHeader from '../../../components/TabHeader'
import { fileUrl } from '../../../modules/trademarks/fileUrl'
import { open } from '../../../navigation/params'
import { homePath } from '../../../utils/homePath'
import { NAV_SPACE } from '../../../theme/layout'

/**
 * Inicio (el "dashboard" móvil): saludo, tarjeta destacada con el usuario y sus números (módulos, opciones, roles),
 * los módulos como accesos rápidos en un grid de 2 columnas, para que los nombres largos no se desborden (cada uno abre la pestaña Módulos con sus opciones
 * desplegadas) y un bloque de atajos (perfil, búsqueda, auditoría, actualizar permisos).
 * Todo sale de lo que ya entrega GET /auth/user: no hay llamadas nuevas.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 36 + NAV_SPACE, gap: 22 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  shortcutHint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, paddingHorizontal: 16, paddingBottom: 12, marginTop: -4 },
})

const greetingFor = (date = new Date()) => {
  const hour = date.getHours()
  if (hour < 12) return 'Buenos días'
  if (hour < 18) return 'Buenas tardes'
  return 'Buenas noches'
}

const Home = () => {
  const router = useRouter()
  const toast = useToast()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { user, navegation, can, reload, permissions } = useAuth()

  // Inicio por rol (homePath de la web): el operario entra directo a «Mis puestos»
  const redirected = useRef(false)
  useEffect(() => {
    if (!user || redirected.current) return
    redirected.current = true
    const path = homePath(permissions)
    if (path !== '/') router.replace(path)
  }, [user, permissions, router])

  const person = user?.employee?.person
  const fullName = [person?.names, person?.last_names].filter(Boolean).join(' ') || user?.username
  const firstName = (person?.names ?? user?.username ?? '').split(' ')[0]
  const position = user?.employee?.position?.name
  const area = user?.employee?.position?.area?.[0]?.name
  const optionsCount = navegation.reduce((sum, module) => sum + (module.submodules ?? []).length, 0)
  const rolesCount = (user?.roles ?? []).length

  const refreshPermissions = async () => {
    try {
      await reload()
      toast.success('Permisos actualizados')
    } catch (error) {
      toast.error(error?.error?.message ?? 'No se pudieron actualizar los permisos')
    }
  }

  const chipIcon = (name) => <Feather name={name} size={13} color={theme.onBrand} />

  return (
    <View style={{ flex: 1 }}>
      <TabHeader kicker={`${greetingFor()} 👋`} title={firstName} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Reveal distance={18}>
          <HeroCard>
            <View style={styles.heroTop}>
              <Avatar uri={fileUrl(person?.photo?.path)} name={fullName} size={58} icon ring onBrand />
              <View style={{ flex: 1 }}>
                <HeroText variant="kicker">Bienvenido a KANRI</HeroText>
                <HeroText variant="title" numberOfLines={2}>
                  {fullName}
                </HeroText>
                {position || area ? (
                  <HeroText variant="muted" numberOfLines={2}>
                    {[position, area].filter(Boolean).join(' · ')}
                  </HeroText>
                ) : null}
              </View>
            </View>
            <View style={styles.heroChips}>
              <HeroChip icon={chipIcon('grid')} value={navegation.length} label={navegation.length === 1 ? 'módulo' : 'módulos'} />
              <HeroChip icon={chipIcon('layers')} value={optionsCount} label={optionsCount === 1 ? 'opción' : 'opciones'} />
              <HeroChip icon={chipIcon('shield')} value={rolesCount} label={rolesCount === 1 ? 'rol' : 'roles'} />
            </View>
          </HeroCard>
        </Reveal>

        <View>
          <SectionTitle
            title="Accesos rápidos"
            subtitle="Tus módulos, a un toque"
            actionLabel="Ver todos"
            onAction={() => router.navigate('/menu')}
          />
          {navegation.length === 0 ? (
            <PageCard style={{ marginBottom: 0 }}>
              <EmptyState
                compact
                icon="lock"
                tint="amber"
                title="Sin módulos asignados"
                text="Pide acceso al administrador y luego toca «Actualizar permisos»."
                actionLabel="Actualizar permisos"
                onAction={refreshPermissions}
              />
            </PageCard>
          ) : (
            <View style={styles.grid}>
              {navegation.map((module, index) => {
                const count = (module.submodules ?? []).length
                return (
                  <Reveal key={module.id} index={index + 1} from="scale" style={{ width: '48%' }}>
                    <QuickTile
                      icon={module.icon}
                      family="nav"
                      index={index}
                      label={module.name}
                      caption={count === 1 ? '1 opción' : `${count} opciones`}
                      style={{ width: '100%' }}
                      onPress={() => open(router, '/menu', { open: String(module.id) }, 'navigate')}
                    />
                  </Reveal>
                )
              })}
            </View>
          )}
        </View>

        <Reveal index={3}>
          <SectionTitle title="Atajos" subtitle="Lo que más se usa" />
          <PageCard flush style={{ marginBottom: 0, paddingVertical: 4 }}>
            <View style={{ paddingHorizontal: 12 }}>
              <ListRow card={false} first icon="user" tint="blue" title="Mi perfil" subtitle="Datos personales, cargo, roles y permisos" onPress={() => router.navigate('/profile')} />
              <ListRow card={false} icon="search" tint="purple" title="Buscar una opción" subtitle="Encuentra cualquier pantalla por su nombre" onPress={() => router.navigate('/menu')} />
              {can('audits.all') ? (
                <ListRow card={false} icon="clock" tint="amber" title="Auditoría" subtitle="Quién hizo qué y cuándo" onPress={() => router.navigate('/audits')} />
              ) : null}
              <ListRow card={false} icon="refresh-cw" tint="green" title="Actualizar permisos" subtitle="Vuelve a cargar tus módulos y accesos" onPress={refreshPermissions} />
            </View>
            <Text style={styles.shortcutHint}>Los módulos y permisos son los mismos que tienes en la web.</Text>
          </PageCard>
        </Reveal>
      </ScrollView>
    </View>
  )
}

export default Home
