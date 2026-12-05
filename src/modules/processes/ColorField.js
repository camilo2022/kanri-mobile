import { useMemo, useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import Feather from '@expo/vector-icons/Feather'
import { FieldLabel } from '../../components/forms'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, size } from '../../theme/layout'

/**
 * Color asociado de un proceso, subproceso u operación (`settings.color`, #RRGGBB). Igual que el selector de color de la
 * web, el sistema no sugiere ninguno: al tocar la muestra se abre una paleta libre (tono, claridad y oscuridad) y el
 * valor hexadecimal se escribe solo en el campo; también se puede digitar el código. El backend no deja repetir un color
 * entre los tres niveles: ese error llega en `settings.color` y se muestra debajo.
 *
 * @param {string} value - '#RRGGBB' o ''
 * @param {(color: string) => void} onChange
 * @param {string|string[]} [errors]
 * @param {string} [label] - 'Color asociado' por defecto
 * @param {boolean} [required]
 * @param {string} [hint] - texto de ayuda bajo el campo ('' para ocultarlo)
 */
const isHex = (text) => /^#[0-9A-F]{6}$/.test(text || '')
const clamp = (n) => Math.min(1, Math.max(0, n))
const HUES = [0, 60, 120, 180, 240, 300, 360]
const PAD_HEIGHT = 160
const HUE_HEIGHT = 26

// h 0-360, s y v 0-1
const hsvToHex = ({ h, s, v }) => {
  const f = (n) => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return `#${[f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
}

const hexToHsv = (hex, keepHue) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: d ? h * 60 : keepHue, s: max ? d / max : 0, v: max }
}

const makeStyles = (t) => ({
  group: { marginBottom: 16 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: t.surfaceAlt,
    borderWidth: 1.5,
    borderColor: t.border,
    borderRadius: radius.button,
    paddingHorizontal: 14,
    minHeight: size.input,
  },
  invalid: { borderColor: t.danger },
  preview: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: t.border },
  hash: { fontFamily: font.montserratBold, fontSize: 15, color: t.gray500 },
  input: { flex: 1, fontFamily: font.montserrat, fontSize: 15, color: t.textEmphasis, paddingVertical: 10 },
  panel: { marginTop: 10, gap: 12 },
  pad: { height: PAD_HEIGHT, borderRadius: radius.input, overflow: 'hidden' },
  hueBar: { height: HUE_HEIGHT, borderRadius: HUE_HEIGHT / 2, overflow: 'hidden' },
  thumb: {
    position: 'absolute',
    width: 22,
    height: 22,
    marginLeft: -11,
    marginTop: -11,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 4,
  },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 6 },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  feedbackText: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
})

// Zona que se arrastra con el dedo: entrega la posición (0-1) dentro de ella
const Drag = ({ style, height, onMove, children }) => {
  const [width, setWidth] = useState(0)
  const move = (event) => {
    const { locationX, locationY } = event.nativeEvent
    onMove(clamp(locationX / (width || 1)), clamp(locationY / height))
  }
  return (
    <View
      style={style}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={move}
      onResponderMove={move}
    >
      {width > 0 ? children(width) : null}
    </View>
  )
}

const ColorField = ({ value = '', onChange, errors, label = 'Color asociado', required = false, hint = 'Con él se reconoce en tablas y botones. No se repite entre procesos, subprocesos ni operaciones.' }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const list = Array.isArray(errors) ? errors : errors ? [errors] : []
  const current = String(value || '').toUpperCase()
  // Lo que se ve en el campo: solo los 6 dígitos, el "#" va fijo adelante (como el placeholder de la web)
  const digits = useMemo(() => current.replace(/[^0-9A-F]/g, '').slice(0, 6), [current])
  const [open, setOpen] = useState(false)
  const [picked, setHsv] = useState({ h: 0, s: 1, v: 1 })
  // Si el código cambia por fuera (se digita o ya venía guardado), la paleta lo sigue
  const hsv = isHex(current) && hsvToHex(picked) !== current ? hexToHsv(current, picked.h) : picked
  const hue = hsvToHex({ h: hsv.h, s: 1, v: 1 })

  const choose = (next) => {
    setHsv(next)
    onChange(hsvToHex(next))
  }

  const type = (text) => {
    const clean = text.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 6)
    onChange(clean ? `#${clean}` : '')
  }

  return (
    <View style={styles.group}>
      <FieldLabel icon="droplet" label={label} required={required} />
      <View style={[styles.box, list.length > 0 && styles.invalid]}>
        <Pressable onPress={() => setOpen((on) => !on)} accessibilityRole="button" accessibilityLabel="Abrir paleta de colores">
          <View style={[styles.preview, { backgroundColor: isHex(current) ? current : theme.tertiaryBg }]} />
        </Pressable>
        <Text style={styles.hash}>#</Text>
        <TextInput
          value={digits}
          onChangeText={type}
          placeholder="RRGGBB"
          placeholderTextColor={theme.gray400}
          style={styles.input}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={6}
        />
        {current ? (
          <Pressable onPress={() => onChange('')} hitSlop={10} accessibilityLabel="Quitar color">
            <Feather name="x" size={16} color={theme.gray500} />
          </Pressable>
        ) : null}
        <Pressable onPress={() => setOpen((on) => !on)} hitSlop={10} accessibilityLabel="Paleta de colores">
          <Feather name={open ? 'chevron-up' : 'sliders'} size={18} color={theme.gray500} />
        </Pressable>
      </View>
      {open ? (
        <View style={styles.panel}>
          <Drag style={styles.pad} height={PAD_HEIGHT} onMove={(x, y) => choose({ ...hsv, s: x, v: 1 - y })}>
            {(width) => (
              <>
                <Svg width={width} height={PAD_HEIGHT} pointerEvents="none">
                  <Defs>
                    <LinearGradient id="cf-sat" x1="0" y1="0" x2="1" y2="0">
                      <Stop offset="0" stopColor="#FFFFFF" />
                      <Stop offset="1" stopColor={hue} />
                    </LinearGradient>
                    <LinearGradient id="cf-val" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                      <Stop offset="1" stopColor="#000000" stopOpacity="1" />
                    </LinearGradient>
                  </Defs>
                  <Rect width={width} height={PAD_HEIGHT} fill="url(#cf-sat)" />
                  <Rect width={width} height={PAD_HEIGHT} fill="url(#cf-val)" />
                </Svg>
                <View pointerEvents="none" style={[styles.thumb, { left: hsv.s * width, top: (1 - hsv.v) * PAD_HEIGHT, backgroundColor: hsvToHex(hsv) }]} />
              </>
            )}
          </Drag>
          <Drag style={styles.hueBar} height={HUE_HEIGHT} onMove={(x) => choose({ ...hsv, h: x * 360 })}>
            {(width) => (
              <>
                <Svg width={width} height={HUE_HEIGHT} pointerEvents="none">
                  <Defs>
                    <LinearGradient id="cf-hue" x1="0" y1="0" x2="1" y2="0">
                      {HUES.map((h) => (
                        <Stop key={h} offset={h / 360} stopColor={hsvToHex({ h, s: 1, v: 1 })} />
                      ))}
                    </LinearGradient>
                  </Defs>
                  <Rect width={width} height={HUE_HEIGHT} fill="url(#cf-hue)" />
                </Svg>
                <View pointerEvents="none" style={[styles.thumb, { left: (hsv.h / 360) * width, top: HUE_HEIGHT / 2, backgroundColor: hue }]} />
              </>
            )}
          </Drag>
        </View>
      ) : null}
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {list.map((message, index) => (
        <View key={index} style={styles.feedback}>
          <Feather name="alert-circle" size={13} color={theme.danger} />
          <Text style={styles.feedbackText}>{message}</Text>
        </View>
      ))}
    </View>
  )
}

export default ColorField
