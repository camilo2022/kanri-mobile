import { useEffect, useRef, useState } from 'react'
import { Modal, Pressable, Text, useWindowDimensions, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow } from '../../theme/layout'

/**
 * Icono de error que reemplaza al popover de la web. Al tocarlo muestra los mensajes de dos formas posibles:
 *  - `variant="popover"`: una ventanita junto al toque que se cierra sola a los 3 s o al tocar fuera.
 *  - `variant="toast"`: un aviso corto abajo que se desvanece solo (el Toast de la app).
 *
 * @param {string[]} messages - mensajes del servidor; sin mensajes no se dibuja nada
 * @param {'popover'|'toast'} [variant]
 * @param {number} [size]
 * @param {Object} [style] - posición del icono (por ejemplo, absoluta dentro de una celda)
 */
const CARD_WIDTH = 240

const makeStyles = (t) => ({
  backdrop: { flex: 1 },
  card: { position: 'absolute', width: CARD_WIDTH, backgroundColor: t.surface, borderRadius: 10, padding: 10, gap: 4, borderWidth: 1, borderColor: t.danger, ...cardShadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  title: { fontFamily: font.montserratBold, fontSize: 12, color: t.dangerDark },
  message: { fontFamily: font.inter, fontSize: 12, color: t.gray700, lineHeight: 16 },
})

const ErrorNote = ({ messages, variant = 'popover', size = 16, style }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const window = useWindowDimensions()
  const timer = useRef(null)
  const [spot, setSpot] = useState(null) // { x, y } del toque en la ventana
  const hasMessages = !!messages && messages.length > 0

  useEffect(() => () => clearTimeout(timer.current), [])

  if (!hasMessages) return null

  const close = () => {
    clearTimeout(timer.current)
    setSpot(null)
  }

  const press = (event) => {
    if (variant === 'toast') {
      toast.error(messages.join(' '), { bottom: true })
      return
    }
    // La ventanita sale junto al toque (pageX/pageY), sin medir el icono, y se cierra sola a los 3 segundos
    const { pageX, pageY } = event.nativeEvent
    if (!Number.isFinite(pageX) || !Number.isFinite(pageY)) return
    setSpot({ x: pageX, y: pageY })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setSpot(null), 3000)
  }

  // Centrada en el toque, sin salirse de la pantalla; si no cabe abajo, va arriba del dedo
  const left = spot ? Math.min(Math.max(8, spot.x - CARD_WIDTH / 2), window.width - CARD_WIDTH - 8) : 0
  const top = spot ? (spot.y + 130 > window.height ? Math.max(8, spot.y - 110) : spot.y + 18) : 0

  return (
    <>
      <Pressable onPress={press} hitSlop={8} style={style} accessibilityLabel="Ver errores de validación">
        <Feather name="alert-circle" size={size} color={theme.danger} />
      </Pressable>
      <Modal visible={!!spot} transparent animationType="none" onRequestClose={close} statusBarTranslucent>
        <Pressable style={styles.backdrop} onPress={close}>
          {spot ? (
            <View style={[styles.card, { left, top }]}>
              <View style={styles.head}>
                <Feather name="alert-circle" size={13} color={theme.danger} />
                <Text style={styles.title}>Errores de validación</Text>
              </View>
              {messages.map((message, index) => (
                <Text key={index} style={styles.message}>
                  {message}
                </Text>
              ))}
            </View>
          ) : null}
        </Pressable>
      </Modal>
    </>
  )
}

export default ErrorNote
