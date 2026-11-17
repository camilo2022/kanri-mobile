import { useEffect, useState } from 'react'
import { Animated, Easing, Image, Platform, View } from 'react-native'
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg'
import Feather from '@expo/vector-icons/Feather'
import { useTheme } from '../theme/ThemeContext'

/**
 * Mascota de KANRI: un pantalón jean con ojos y boca, y la "B" de la marca como etiqueta en la pretina. Cambia de
 * gesto según lo que pasa y la cara está siempre en movimiento: parpadea, mueve las cejas, la boca y las pupilas, y
 * el cuerpo flota y se mece (cada gesto tiene además su propio movimiento de cabeza).
 *
 * @param {'worried'|'locked'|'confused'|'dizzy'|'sad'|'happy'} [mood]
 *   worried = sin conexión (tiembla de nervios, gota de sudor) · locked = sin permiso (niega con la cabeza, ceja
 *   que sube y mira de reojo) · confused = no encontrado (busca con los ojos, inclina la cabeza) ·
 *   dizzy = error del servidor (pupilas que giran, bamboleo) · sad = error cualquiera (llora) · happy = todo bien
 * @param {number} [size] - ancho en píxeles (el alto es 1.17 veces)
 */
const DENIM = '#3f6296'
const DENIM_DARK = '#2d4a78'
const DENIM_LIGHT = '#5a82b8'
const INK = '#1d2a44'

const BADGES = { worried: 'wifi-off', locked: 'lock', confused: 'help-circle', dizzy: 'zap' }

const JeansMascot = ({ mood = 'sad', size = 120 }) => {
  const { theme } = useTheme()
  const native = Platform.OS !== 'web'
  const [float] = useState(() => new Animated.Value(0))
  const [drop] = useState(() => new Animated.Value(0))
  // Reloj de la cara (segundos): las expresiones se calculan a partir de él, unas 14 veces por segundo
  const [time, setTime] = useState(0)

  useEffect(() => {
    const start = Date.now()
    const id = setInterval(() => setTime((Date.now() - start) / 1000), 70)
    return () => clearInterval(id)
  }, [])

  // Flota y se mece sin parar
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(float, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: native }))
    loop.start()
    return () => loop.stop()
  }, [float, native])

  // La gota de sudor resbala y se repite
  useEffect(() => {
    if (mood !== 'worried') return
    const loop = Animated.loop(Animated.timing(drop, { toValue: 1, duration: 1500, easing: Easing.in(Easing.quad), useNativeDriver: native }))
    loop.start()
    return () => loop.stop()
  }, [mood, drop, native])

  const s = time
  const blink = s % 3.6 < 0.14 || (s % 7.3 > 5.1 && s % 7.3 < 5.24)
  const wave = (speed, amount, phase = 0) => Math.sin(s * speed + phase) * amount

  // Movimiento de cabeza propio de cada gesto (grados)
  const cycle = s % 3.2
  const head = {
    // "No, no, no": niega con la cabeza durante un segundo y descansa
    locked: cycle < 1.1 ? Math.sin(cycle * 17) * 9 : 0,
    worried: wave(26, 1.6),
    confused: wave(1.6, 7),
    dizzy: wave(2.4, 9),
    sad: wave(1.2, 2),
    happy: wave(3, 3),
  }[mood]

  const bob = float.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -7, 0] })
  const sway = float.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: ['0deg', '2.5deg', '0deg', '-2.5deg', '0deg'] })
  const width = size
  const height = size * 1.17
  const k = size / 120

  // Pupilas: dónde miran en cada gesto
  const swirl = mood === 'dizzy' ? { x: Math.cos(s * 7) * 3.4, y: Math.sin(s * 7) * 3.4 } : null
  const pupilX = swirl ? swirl.x : mood === 'confused' ? wave(1.9, 3.6) : mood === 'locked' ? (cycle < 1.1 ? 0 : wave(1.1, 3.2)) : mood === 'worried' ? wave(22, 0.8) : wave(0.8, 1)
  const pupilY = swirl ? swirl.y : mood === 'sad' ? 2 + wave(2, 0.5) : mood === 'worried' ? 1.4 + wave(19, 0.6) : mood === 'confused' ? wave(1.3, 1.6, 1) : 0

  const eye = (cx, side) => {
    const lid = mood === 'locked' ? 4.6 : 0 // párpado a medio cerrar: cara de "no me convences"
    const ry = blink ? 0.9 : mood === 'sad' ? 8.6 : 8
    return (
      <G key={cx}>
        <Ellipse cx={cx} cy={52} rx={7.6} ry={ry} fill="#fff" />
        {!blink ? <Circle cx={cx + pupilX} cy={52 + pupilY} r={mood === 'dizzy' ? 3 : 3.5} fill={INK} /> : null}
        {!blink ? <Circle cx={cx + pupilX + 1.1} cy={50.8 + pupilY} r={1} fill="#fff" /> : null}
        {lid && !blink ? <Rect x={cx - 8.5} y={42} width={17} height={4 + lid} fill={DENIM} /> : null}
        {mood === 'sad' && !blink ? <Ellipse cx={cx} cy={58.6} rx={5.5} ry={1.6} fill="#9fd0ff" opacity={0.55} /> : null}
        {/* Lágrimas que caen */}
        {mood === 'sad' ? (
          <Ellipse cx={cx + side * 4} cy={58 + ((s * 0.9 + (side > 0 ? 0.5 : 0)) % 1) * 16} rx={1.7} ry={2.5} fill="#7cc4ff" opacity={1 - ((s * 0.9 + (side > 0 ? 0.5 : 0)) % 1)} />
        ) : null}
      </G>
    )
  }

  // Cejas: cada gesto las mueve a su manera
  const raise = wave(2.2, 1.6)
  const brows = {
    worried: [`M36 ${40 + raise} L50 ${44 - raise}`, `M84 ${40 + raise} L70 ${44 - raise}`],
    locked: [`M36 45 L52 ${41 + (cycle < 1.1 ? 0 : -1.5)}`, `M84 ${cycle < 1.1 ? 45 : 36} L68 ${cycle < 1.1 ? 41 : 39}`],
    confused: [`M37 ${43 - raise} L51 ${41 - raise}`, `M69 ${38 + raise} L83 ${41 + raise}`],
    dizzy: [`M37 ${40 + raise} Q44 ${36 + raise} 51 ${40 + raise}`, `M69 ${40 - raise} Q76 ${36 - raise} 83 ${40 - raise}`],
    sad: [`M37 ${44 + raise * 0.5} L51 ${40 + raise * 0.5}`, `M83 ${44 + raise * 0.5} L69 ${40 + raise * 0.5}`],
    happy: [`M37 ${41 - raise} Q44 ${37 - raise} 51 ${41 - raise}`, `M69 ${41 - raise} Q76 ${37 - raise} 83 ${41 - raise}`],
  }[mood]

  // Boca: se mueve y cambia de forma con el tiempo
  const open = (Math.sin(s * 5) + 1) / 2
  const mouth = {
    worried: <Path d={`M45 72 Q51 ${66 + wave(10, 3)} 57 72 T69 72 T77 ${70 + wave(8, 1.5)}`} fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />,
    locked: cycle < 1.1 ? (
      <Ellipse cx={60} cy={73} rx={5 + wave(17, 1.2)} ry={2.2} fill={INK} />
    ) : (
      <Path d={`M48 ${73 + wave(2, 0.8)} Q60 ${69 + wave(2, 0.8)} 72 ${73 + wave(2, 0.8)}`} fill="none" stroke={INK} strokeWidth={2.8} strokeLinecap="round" />
    ),
    confused: <Ellipse cx={60} cy={72} rx={3.4 + open * 1.8} ry={4 + open * 2.4} fill={INK} />,
    dizzy: <Path d={`M44 72 Q52 ${72 + wave(9, 6)} 60 72 T76 72`} fill="none" stroke={INK} strokeWidth={2.8} strokeLinecap="round" />,
    sad: <Path d={`M47 ${76 + wave(14, 0.6)} Q60 ${64 + wave(11, 1.2)} 73 ${76 + wave(14, 0.6)}`} fill="none" stroke={INK} strokeWidth={2.8} strokeLinecap="round" />,
    happy: <Path d={`M46 ${68 - open * 1.5} Q60 ${80 + open * 5} 74 ${68 - open * 1.5}`} fill="none" stroke={INK} strokeWidth={2.8} strokeLinecap="round" />,
  }[mood]

  const badge = BADGES[mood]

  return (
    <Animated.View style={{ width, height, transform: [{ translateY: bob }, { rotate: sway }, { rotate: `${head}deg` }] }}>
      <Svg width={width} height={height} viewBox="0 0 120 140">
        {/* Sombra en el suelo */}
        <Ellipse cx={60} cy={136} rx={34} ry={3.4} fill="#000" opacity={0.1} />
        {/* Piernas */}
        <Path d="M20 22 H100 L106 124 Q106 128 102 128 H66 Q62 128 62 124 L60 80 L58 124 Q58 128 54 128 H18 Q14 128 14 124 Z" fill={DENIM} />
        {/* Sombra del lado derecho */}
        <Path d="M60 80 L62 124 Q62 128 66 128 H102 Q106 128 106 124 L100 22 H88 L96 124 H66 Z" fill={DENIM_DARK} opacity={0.18} />
        {/* Bolsillos traseros, del mismo tono (sin pespuntes de color) */}
        <Path d="M76 90 H94 V104 L85 110 L76 104 Z" fill={DENIM_DARK} opacity={0.22} />
        <Path d="M26 90 H44 V104 L35 110 L26 104 Z" fill={DENIM_DARK} opacity={0.22} />
        {/* Pretina */}
        <Rect x={16} y={8} width={88} height={18} rx={5} fill={DENIM_LIGHT} />
        <Circle cx={60} cy={17} r={2.6} fill={DENIM_DARK} opacity={0.6} />
        {/* Presillas */}
        <Rect x={30} y={6} width={5} height={22} rx={2} fill={DENIM_DARK} opacity={0.35} />
        <Rect x={85} y={6} width={5} height={22} rx={2} fill={DENIM_DARK} opacity={0.35} />
        {/* Cara */}
        {eye(46, -1)}
        {eye(74, 1)}
        {brows.map((d, index) => (
          <Path key={index} d={d} stroke={INK} strokeWidth={2.8} strokeLinecap="round" fill="none" />
        ))}
        {mouth}
        {/* Mejillas */}
        {mood === 'happy' ? (
          <G opacity={0.5} fill="#f08a8a">
            <Circle cx={36} cy={64} r={4} />
            <Circle cx={84} cy={64} r={4} />
          </G>
        ) : null}
        {/* Bolitas de mareo girando sobre la cabeza */}
        {mood === 'dizzy' ? (
          <G fill="#f5c542">
            {[0, 1, 2].map((i) => (
              <Circle key={i} cx={60 + Math.cos(s * 4 + i * 2.1) * 22} cy={32 + Math.sin(s * 4 + i * 2.1) * 4} r={2.2} />
            ))}
          </G>
        ) : null}
        {/* Línea de "ejem" cuando niega con la cabeza */}
        {mood === 'locked' && cycle < 1.1 ? <Line x1={14} y1={56} x2={8} y2={56} stroke={INK} strokeWidth={1.6} strokeLinecap="round" opacity={0.4} /> : null}
      </Svg>

      {/* La "B" de la marca como etiqueta de cuero en la pretina */}
      <View
        style={{
          position: 'absolute',
          left: 74 * k,
          top: 12 * k,
          width: 22 * k,
          height: 20 * k,
          borderRadius: 3 * k,
          backgroundColor: '#fff',
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: '#000',
          shadowOpacity: 0.2,
          shadowRadius: 2,
          shadowOffset: { width: 0, height: 1 },
        }}
      >
        <Image source={require('../../assets/logo-b.png')} style={{ width: 17 * k, height: 12 * k }} resizeMode="contain" />
      </View>

      {/* Gota de sudor (sin conexión) */}
      {mood === 'worried' ? (
        <Animated.View
          style={{
            position: 'absolute',
            left: 94 * k,
            top: 38 * k,
            opacity: drop.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 1, 1, 0] }),
            transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [0, 22 * k] }) }],
          }}
        >
          <Feather name="droplet" size={16 * k} color="#5aa9e6" />
        </Animated.View>
      ) : null}

      {/* Distintivo del problema, en la esquina */}
      {badge ? (
        <View
          style={{
            position: 'absolute',
            left: -4 * k,
            top: 4 * k,
            width: 30 * k,
            height: 30 * k,
            borderRadius: 15 * k,
            backgroundColor: theme.surface,
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: '#000',
            shadowOpacity: 0.18,
            shadowRadius: 4,
            shadowOffset: { width: 0, height: 2 },
            elevation: 3,
          }}
        >
          <Feather name={badge} size={16 * k} color={mood === 'worried' ? theme.warningDark : theme.dangerDark} />
        </View>
      ) : null}
    </Animated.View>
  )
}

export default JeansMascot
