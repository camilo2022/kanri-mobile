import { useEffect, useState } from 'react'
import { Animated, Easing, Image, Text, View } from 'react-native'
import { usePathname, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import PressableScale from './PressableScale'
import useKeyboard from '../hooks/useKeyboard'
import { confirmLeave } from '../hooks/useDiscardGuard'
import { useNotifications } from '../context/NotificationsContext'
import { useChrome } from '../context/ChromeContext'
import { navInsetOf } from '../theme/layout'

const LOGO = require('../../assets/logo-b.png')
const LOGO_WHITE = require('../../assets/logo-b-white.png')
const LOGO_RATIO = 811 / 1112 // alto / ancho del logo

const BAR = 64 // alto de la barra
const SIDE = 18 // separación con los bordes laterales
const RADIUS = 28 // redondeo de la barra
const PILL = 46 // alto de la pastilla del acceso activo
const PILL_WIDTH = 56 // ancho de la pastilla del acceso activo (solo el icono, centrado en su espacio)

/**
 * Menú fijo de abajo, igual en TODAS las pantallas con sesión (listas, formularios, detalles…), con el estilo
 * "Neumorphism": una barra del mismo color del fondo que parece levantada de él por dos sombras suaves (una clara
 * arriba a la izquierda y una oscura abajo a la derecha). Solo íconos de contorno, sin nombres; el acceso activo queda
 * dentro de una pastilla hundida con su icono en el azul de la marca, siempre en el centro de su espacio. Va FLOTANDO sobre el contenido (posición absoluta
 * en `(app)/_layout.js`), no le quita espacio a la pantalla. Se oculta mientras el teclado está abierto
 * y en las pantallas que lo piden con `useHiddenNav` (registrar trabajo y el escáner).
 *
 * Las dos sombras necesitan dos capas (una vista solo dibuja una sombra). En Android solo se ve la oscura (elevation).
 * Notificaciones aún no tiene contenido ni ruta propia (/notifications muestra "Próximamente"). La auditoría ya no tiene acceso aquí:
 * se consulta desde cada elemento.
 */
const makeStyles = (t) => ({
  wrap: { paddingHorizontal: SIDE, backgroundColor: 'transparent' },
  // Capa de la luz: sombra clara hacia arriba a la izquierda
  light: {
    borderRadius: RADIUS,
    backgroundColor: t.bg,
    shadowColor: '#ffffff',
    shadowOpacity: t.isDark ? 0.07 : 1,
    shadowRadius: 10,
    shadowOffset: { width: -5, height: -5 },
  },
  // Capa de la sombra: oscura hacia abajo a la derecha
  dark: {
    height: BAR,
    borderRadius: RADIUS,
    backgroundColor: t.bg,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    shadowColor: t.isDark ? '#000000' : '#8a97b5',
    shadowOpacity: t.isDark ? 0.55 : 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 5, height: 5 },
    elevation: 6,
  },
  item: { height: PILL, justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -8, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: t.danger, borderWidth: 1.5, borderColor: t.surface },
  badgeText: { fontFamily: font.interBold, fontSize: 10, color: t.onBrand },
  pill: { width: PILL_WIDTH, height: PILL, borderRadius: PILL / 2, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
})

// Cada acceso: ruta, nombre (solo para accesibilidad) e ícono de contorno
const ITEMS = {
  // Inicio es el logo B de KANRI, siempre en la mitad del menú (azul en tema claro, blanco en oscuro)
  home: { path: '/', label: 'Inicio', image: LOGO, imageDark: LOGO_WHITE },
  menu: { path: '/menu', label: 'Módulos', icon: 'grid' },
  dashboard: { path: '/dashboard', label: 'Chat IA', icon: 'message-circle' },
  notifications: { path: '/notifications', label: 'Notificaciones', icon: 'bell' },
  profile: { path: '/profile', label: 'Perfil', icon: 'user' },
}

/** Un acceso: solo el icono, centrado; al activarse se pinta una pastilla hundida detrás (animado). */
const NavItem = ({ item, active, onPress, theme, styles, count = 0 }) => {
  const [progress] = useState(() => new Animated.Value(active ? 1 : 0))
  useEffect(() => {
    const animation = Animated.timing(progress, { toValue: active ? 1 : 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false })
    animation.start()
    return () => animation.stop()
  }, [active, progress])

  const background = progress.interpolate({ inputRange: [0, 1], outputRange: ['rgba(24,87,182,0)', theme.tabActiveBg] })

  return (
    <Animated.View style={[styles.item, { flex: 1 }]}>
      <PressableScale
        scaleTo={0.94}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={item.label}
        accessibilityState={{ selected: active }}
        style={{ flex: 1, justifyContent: 'center' }}
      >
        <Animated.View style={[styles.pill, { backgroundColor: background }]}>
          {item.image ? (
            <Image source={theme.isDark ? item.imageDark : item.image} style={{ width: 34, height: 34 * LOGO_RATIO, opacity: active ? 1 : 0.75 }} resizeMode="contain" />
          ) : (
            <View>
              <Feather name={item.icon} size={22} color={active ? theme.blue : theme.gray500} />
              {count > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
                </View>
              ) : null}
            </View>
          )}
        </Animated.View>
      </PressableScale>
    </Animated.View>
  )
}

const BottomBar = () => {
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const pathname = usePathname()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const keyboardOpen = useKeyboard().open
  const { unread } = useNotifications()

  const { navHidden } = useChrome()

  if (keyboardOpen || navHidden) return null

  // El logo B (Inicio) va en la mitad del menú
  const keys = ['menu', 'dashboard', 'notifications', 'profile']
  keys.splice(Math.floor((keys.length + 1) / 2), 0, 'home')

  return (
    <View style={[styles.wrap, { paddingBottom: navInsetOf(insets) + 10 }]} pointerEvents="box-none">
      <View style={styles.light}>
        <View style={styles.dark}>
          {keys.map((key) => (
            <NavItem key={key} item={ITEMS[key]} active={pathname === ITEMS[key].path} onPress={async () => {
                // Un formulario con datos sin guardar pregunta antes de salir (M-06)
                if (await confirmLeave()) router.navigate(ITEMS[key].path)
              }} theme={theme} styles={styles} count={key === 'notifications' ? unread : 0} />
          ))}
        </View>
      </View>
    </View>
  )
}

export default BottomBar
