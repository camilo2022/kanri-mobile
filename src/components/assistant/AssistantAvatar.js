import { useEffect, useId, useState } from 'react'
import { AccessibilityInfo } from 'react-native'
import Svg, { Circle, ClipPath, Defs as SvgDefs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop, Use } from 'react-native-svg'
import { useTheme } from '../../theme/ThemeContext'
import { B_PATH, BELLY_PATH, FACE_PATH } from './blessi.paths'

/**
 * Blessi, la mascota del asistente: la B del logo con cara, guantes y estrellitas (diseño aprobado en la web:
 * kanri-frontend/src/components/assistant/AssistantAvatar.js, blessi-avatar.css y blessi-demo.html). El dibujo es el mismo;
 * como en el celular no hay CSS, cada animación del CSS se calcula aquí a partir de un reloj (como JeansMascot) con los
 * mismos tiempos y valores, y se escribe en el `transform` de cada pieza.
 * Sin `round`: barriga sin relleno, B blanco azulado en modo oscuro y, del 1 de diciembre al 6 de enero, gorro de Papá Noel
 * (y nieve si lleva decoraciones). El redondo no cambia con el tema ni con la temporada.
 *
 * @param {'idle'|'wave'|'listen'|'think'|'talk'} [state]
 * @param {number} [size] - ancho en px (en `round`, el diámetro)
 * @param {boolean} [idleWave] - en reposo, cada ~7 s saluda 2,6 s
 * @param {boolean} [round] - recortado en círculo (burbujas y encabezados)
 * @param {boolean} [animated] - false = pose quieta (listas largas de mensajes)
 * @param {boolean} [decorations] - sombra del piso y estrellitas (por defecto solo desde 120 px y sin `round`)
 */
const VIEW_WIDTH = 1020
const VIEW_HEIGHT = 790
const IDLE_WAVE_EVERY = 7000
const IDLE_WAVE_FOR = 2600
const DECORATIONS_FROM = 120
const TICK_MS = 66
const SPARKLE = 'M0 -16C2 -4 4 -2 16 0C4 2 2 4 0 16C-2 4 -4 2 -16 0C-4 -2 -2 -4 0 -16Z'

const SPARKS = [
  { x: 250, y: 60, scale: 1.1, fill: '#a5b4fc', delay: 0 },
  { x: 135, y: 300, scale: 0.75, fill: '#f0c419', delay: -0.9 },
  { x: 1075, y: 390, scale: 0.95, fill: '#a5b4fc', delay: -1.6 },
  { x: 1040, y: 575, scale: 0.6, fill: '#f0c419', delay: -0.4 },
  { x: 470, y: -55, scale: 0.65, fill: '#a5b4fc', delay: -2.1 },
  { x: 125, y: 480, scale: 0.5, fill: '#7c5cd6', delay: -1.2 },
  { x: 720, y: -75, scale: 0.5, fill: '#f0c419', delay: -1.9 },
]

/* ---------- Funciones de tiempo (las @keyframes del CSS) ---------- */

// Fase 0..1 de un ciclo de `period` segundos con retraso `delay` (segundos, puede ser negativo)
const phase = (t, period, delay = 0) => (((t - delay) / period) % 1 + 1) % 1
// Ida y vuelta suave (ease-in-out alternado): 0 → 1 → 0
const swing = (p) => 0.5 - 0.5 * Math.cos(2 * Math.PI * p)
// Interpolación lineal entre puntos [fase, valor]
const keyframes = (points, p) => {
  for (let i = 1; i < points.length; i += 1) {
    const [p1, v1] = points[i]
    if (p <= p1) {
      const [p0, v0] = points[i - 1]
      return p1 === p0 ? v1 : v0 + ((v1 - v0) * (p - p0)) / (p1 - p0)
    }
  }
  return points[points.length - 1][1]
}
const mix = (a, b, k) => a + (b - a) * k
// Giro y escala alrededor de un punto
const rotateAt = (angle, cx, cy) => `rotate(${angle} ${cx} ${cy})`
const scaleAt = (sx, sy, cx, cy) => `translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${-cx} ${-cy})`

const blink = (t) => keyframes([[0, 1], [0.91, 1], [0.94, 0.08], [0.97, 1], [1, 1]], phase(t, 4.6))
const IRIS_LOOK = [[0, [0, 0]], [0.18, [0, 0]], [0.26, [-8, 1]], [0.4, [-8, 1]], [0.5, [0, 0]], [0.62, [0, 0]], [0.7, [8, -3]], [0.84, [8, -3]], [1, [0, 0]]]
const lookAt = (t) => {
  const p = phase(t, 7)
  return [keyframes(IRIS_LOOK.map(([k, v]) => [k, v[0]]), p), keyframes(IRIS_LOOK.map(([k, v]) => [k, v[1]]), p)]
}
const IRIS_FIXED = { wave: [2, -5], listen: [9, 0], think: [7, -11], talk: [0, 2] }

// Estado de las cejas: [subida izquierda, giro izquierda, subida derecha, giro derecha]
const browsFor = (mode, t) => {
  if (mode === 'wave') return { all: -9, l: [0, 0], r: [0, 0] }
  if (mode === 'talk') return { all: -6 * swing(phase(t, 0.9)), l: [0, 0], r: [0, 0] }
  if (mode === 'think') return { all: 0, l: [-12, -10], r: [5, 12] }
  if (mode === 'listen') return { all: 0, l: [-3, 0], r: [-12, -6] }
  return { all: keyframes([[0, 0], [0.8, 0], [0.86, -7], [0.92, -7], [1, 0]], phase(t, 7)), l: [0, 0], r: [0, 0] }
}

// Pop de los brazos al entrar en un estado: 0 → 1.12 → 1 en 0,5 s
const pop = (since) => {
  const p = Math.min(since / 0.5, 1)
  return keyframes([[0, 0], [0.7, 1.12], [1, 1]], p)
}

/* ---------- Piezas del dibujo ---------- */

const AvatarDefs = ({ id, round }) => (
  <SvgDefs>
    <Path id={`${id}-b`} d={B_PATH} fillRule="evenodd" />
    <LinearGradient id={`${id}-grad`} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor="#4646c8" />
      <Stop offset=".45" stopColor="#2a2a95" />
      <Stop offset="1" stopColor="#1b1b63" />
    </LinearGradient>
    <LinearGradient id={`${id}-sheen`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#ffffff" stopOpacity=".42" />
      <Stop offset=".38" stopColor="#ffffff" stopOpacity="0" />
    </LinearGradient>
    <LinearGradient id={`${id}-face`} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor="#ffffff" />
      <Stop offset="1" stopColor="#dcdcfb" />
    </LinearGradient>
    <RadialGradient id={`${id}-iris`} cx=".4" cy=".35" r=".7">
      <Stop offset="0" stopColor="#7d8bff" />
      <Stop offset="1" stopColor="#2f2fb0" />
    </RadialGradient>
    <RadialGradient id={`${id}-glovegrad`} cx=".35" cy=".3" r=".8">
      <Stop offset="0" stopColor="#ffffff" />
      <Stop offset="1" stopColor="#d9d9f7" />
    </RadialGradient>
    <G id={`${id}-glove`}>
      <Ellipse cx="0" cy="0" rx="26" ry="23" fill={`url(#${id}-glovegrad)`} stroke="#24247f" strokeWidth="4" />
      <Ellipse cx="-16" cy="-15" rx="8.5" ry="12" transform="rotate(-38 -16 -15)" fill={`url(#${id}-glovegrad)`} stroke="#24247f" strokeWidth="4" />
      <Path d="M-4 -10 Q6 -14 14 -6" fill="none" stroke="#24247f" strokeWidth="2.5" strokeLinecap="round" opacity=".45" />
      <Ellipse cx="-8" cy="-7" rx="7" ry="4" fill="#ffffff" opacity=".9" />
    </G>
    {round ? (
      <ClipPath id={`${id}-clip`}>
        <Circle cx={ROUND.x} cy={ROUND.y} r={ROUND.r} />
      </ClipPath>
    ) : null}
  </SvgDefs>
)

const Limb = ({ d }) => (
  <>
    <Path d={d} fill="none" stroke="#24247f" strokeWidth="24" strokeLinecap="round" />
    <Path d={d} fill="none" stroke="#5252c9" strokeWidth="5" strokeLinecap="round" transform="translate(-1 -5)" opacity=".75" />
  </>
)

const Arms = ({ id, mode, t, since }) => {
  const glove = <Use href={`#${id}-glove`} />
  const grow = pop(since)
  const right = scaleAt(grow, grow, 840, 276)
  const left = scaleAt(grow, grow, 640, 292)
  if (mode === 'talk') {
    const gr = rotateAt(mix(-9, 12, swing(phase(t, 1.1))), 840, 276)
    const gl = rotateAt(mix(-9, 12, swing(phase(t, 1.1, -0.55))), 640, 292)
    return (
      <>
        <G transform="translate(-27 0)">
          <G transform={right}>
            <G transform={gr}>
              <Limb d="M840 276 Q915 282 978 318" />
              <G transform="translate(1000 330) rotate(20) scale(1.55)">{glove}</G>
            </G>
          </G>
        </G>
        <G transform="translate(-5 0)">
          <G transform={left}>
            <G transform={gl}>
              <Limb d="M640 292 Q572 300 518 332" />
              <G transform="translate(497 344) rotate(-20) scale(1.55) scale(-1 1)">{glove}</G>
            </G>
          </G>
        </G>
      </>
    )
  }
  if (mode === 'wave') {
    const hand = rotateAt(mix(-16, 20, swing(phase(t, 0.55))), 0, 25)
    return (
      <G transform="translate(-27 0)">
        <G transform={right}>
          <Limb d="M840 276 Q955 262 1018 192" />
          <G transform="translate(1030 160)">
            <G transform={hand}>
              <G transform="rotate(-25) scale(1.6)">{glove}</G>
            </G>
          </G>
        </G>
      </G>
    )
  }
  if (mode === 'listen') {
    return (
      <G transform="translate(-27 0)">
        <G transform={right}>
          <Limb d="M840 276 Q995 285 1026 200" />
          <G transform="translate(1030 170) rotate(-105) scale(1.55)">{glove}</G>
        </G>
      </G>
    )
  }
  if (mode === 'think') {
    return (
      <G transform="translate(-5 0)">
        <G transform={left}>
          <Limb d="M640 292 Q700 310 742 262" />
          <G transform="translate(758 246) rotate(-62) scale(1.55) scale(-1 1)">{glove}</G>
        </G>
      </G>
    )
  }
  return null
}

const Eye = ({ x, y, id, closed, iris }) => (
  <G transform={scaleAt(1, closed, x, y)}>
    <Ellipse cx={x} cy={y} rx="27" ry="35" fill="#ffffff" stroke="#15154f" strokeWidth="4.5" />
    <G transform={`translate(${iris[0]} ${iris[1]})`}>
      <Circle cx={x} cy={y + 4} r="16" fill={`url(#${id}-iris)`} />
      <Circle cx={x} cy={y + 4} r="7.5" fill="#0b0b2e" />
      <Circle cx={x - 5} cy={y - 2} r="4.6" fill="#ffffff" />
      <Circle cx={x + 5} cy={y + 10} r="2" fill="#ffffff" opacity=".8" />
    </G>
  </G>
)

const Brow = ({ d, cx, cy, lift, move }) => (
  <G transform={`translate(0 ${lift + move[0]}) ${rotateAt(move[1], cx, cy)}`}>
    <Path d={d} fill="none" stroke="#ffffff" strokeWidth="13" strokeLinecap="round" />
    <Path d={d} fill="none" stroke="#15154f" strokeWidth="7" strokeLinecap="round" />
  </G>
)

const MouthLine = ({ d }) => (
  <>
    <Path d={d} fill="none" stroke="#ffffff" strokeWidth="12" strokeLinecap="round" />
    <Path d={d} fill="none" stroke="#15154f" strokeWidth="6" strokeLinecap="round" />
  </>
)

const Face = ({ id, mode, t }) => {
  const closed = blink(t)
  const iris = IRIS_FIXED[mode] ?? lookAt(t)
  const brows = browsFor(mode, t)
  const eyes = mode === 'listen' ? scaleAt(1.05, 1.05, 828, 108) : ''
  return (
    <G transform="translate(783.2 112) scale(1.55) translate(-830 -112)">
      <G transform={eyes}>
        <G transform="rotate(-8 828 108)">
          <Eye x={800} y={112} id={id} closed={closed} iris={iris} />
          <Eye x={857} y={106} id={id} closed={closed} iris={iris} />
        </G>
      </G>
      <Brow d="M774 64 Q798 50 822 58" cx={798} cy={57} lift={brows.all} move={brows.l} />
      <Brow d="M836 56 Q860 42 884 50" cx={860} cy={48} lift={brows.all} move={brows.r} />
      {mode === 'idle' || mode === 'wave' ? <MouthLine d="M808 160 Q830 178 854 154" /> : null}
      {mode === 'talk' ? (
        <G transform={scaleAt(1, mix(0.3, 1, swing(phase(t, 0.3))), 831, 163)}>
          <Ellipse cx="831" cy="163" rx="15" ry="13" fill="#15154f" stroke="#ffffff" strokeWidth="4" />
          <Ellipse cx="831" cy="169" rx="8" ry="4.5" fill="#ff7aa8" />
        </G>
      ) : null}
      {mode === 'think' ? <MouthLine d="M814 164 Q822 158 831 162 Q840 166 848 159" /> : null}
      {mode === 'listen' ? <Ellipse cx="831" cy="162" rx="8" ry="9.5" fill="#15154f" stroke="#ffffff" strokeWidth="4" /> : null}
    </G>
  )
}

// Colores de la B. Sin `round` la barriga queda sin relleno (se ve el fondo) y, en modo oscuro, la B pasa a blanco
// azulado con la cara sin relleno para que se lean los ojos, las cejas y la boca (blessi-avatar.scss de la web)
const LETTER_LIGHT = { deep: '#12124a', edge: '#1a1a5e' }
const LETTER_DARK = { deep: '#8b90c8', edge: '#b7bbe6', main: '#f4f5ff' }

const Letter = ({ id, mode, t, round, dark, withFace = true }) => {
  const colors = dark && !round ? LETTER_DARK : LETTER_LIGHT
  return (
    <>
      {round ? <Path d={BELLY_PATH} fill="#eeeefc" /> : null}
      {dark && !round ? null : <Path d={FACE_PATH} fill={`url(#${id}-face)`} />}
      <Use href={`#${id}-b`} transform="translate(8 11)" fill={colors.deep} />
      <Use href={`#${id}-b`} transform="translate(4 5.5)" fill={colors.edge} />
      <Use href={`#${id}-b`} fill={colors.main ?? `url(#${id}-grad)`} />
      <Use href={`#${id}-b`} fill={`url(#${id}-sheen)`} />
      {withFace ? <Face id={id} mode={mode} t={t} /> : null}
    </>
  )
}

const Reactions = ({ mode, t }) => {
  if (mode === 'think') {
    const dots = [{ cx: 1012, cy: 34, r: 6, delay: 0 }, { cx: 1042, cy: 2, r: 9, delay: 0.2 }, { cx: 1082, cy: -40, r: 13, delay: 0.4 }]
    return (
      <G transform="translate(-27 0)">
        {dots.map((dot) => {
          const k = swing(phase(t, 1.2, dot.delay))
          return <Circle key={dot.cx} cx={dot.cx} cy={dot.cy - 7 * k} r={dot.r} fill="#a5b4fc" opacity={mix(0.25, 1, k)} />
        })}
      </G>
    )
  }
  if (mode === 'listen') {
    const waves = [{ d: 'M1080 146 Q1070 170 1080 194', delay: 0 }, { d: 'M1102 134 Q1088 170 1102 206', delay: 0.35 }, { d: 'M1124 122 Q1106 170 1124 218', delay: 0.7 }]
    return (
      <G transform="translate(-27 0)" fill="none" stroke="#7c5cd6" strokeWidth="5" strokeLinecap="round">
        {waves.map((wave) => {
          const p = phase(t, 1.5, wave.delay)
          return <Path key={wave.d} d={wave.d} transform={`translate(${keyframes([[0, 16], [1, -8]], p)} 0)`} opacity={keyframes([[0, 0], [0.5, 1], [1, 0]], p)} />
        })}
      </G>
    )
  }
  return null
}

/* ---------- Temporada navideña (1 de diciembre al 6 de enero, fecha del dispositivo) ---------- */

const isChristmas = () => {
  const today = new Date()
  return today.getMonth() === 11 || (today.getMonth() === 0 && today.getDate() <= 6)
}

// 14 copos: posición, radio, duración de la caída (s), retraso (s) y vaivén lateral (bl-snow-fall de la web)
const FLAKES = [
  { x: 140, r: 7, dur: 9, delay: -1, drift: 26 },
  { x: 260, r: 5, dur: 11, delay: -6, drift: -22 },
  { x: 380, r: 8, dur: 8, delay: -3, drift: 30 },
  { x: 500, r: 5, dur: 12, delay: -9, drift: -18 },
  { x: 610, r: 7, dur: 9.5, delay: -4, drift: 24 },
  { x: 720, r: 5, dur: 10.5, delay: -7, drift: -26 },
  { x: 830, r: 8, dur: 8.5, delay: -2, drift: 20 },
  { x: 940, r: 6, dur: 11.5, delay: -8, drift: -30 },
  { x: 1050, r: 7, dur: 9, delay: -5, drift: 22 },
  { x: 200, r: 4, dur: 13, delay: -10, drift: -16 },
  { x: 440, r: 4, dur: 12.5, delay: -11, drift: 18 },
  { x: 670, r: 4, dur: 13.5, delay: -12, drift: -20 },
  { x: 890, r: 4, dur: 12, delay: -3.5, drift: 16 },
  { x: 1000, r: 5, dur: 10, delay: -6.5, drift: -24 },
]
const FLAKE_LIGHT = { fill: '#eef0ff', stroke: '#a9b1ee', strokeOpacity: 1 }
const FLAKE_DARK = { fill: '#ffffff', stroke: '#ffffff', strokeOpacity: 0.4 }

// Nieve: cada copo baja en línea recta de tiempo con un vaivén (0 → drift a mitad de camino → -0,6 drift al final)
const Snow = ({ t, dark }) => {
  const colors = dark ? FLAKE_DARK : FLAKE_LIGHT
  return (
    <G fill={colors.fill} stroke={colors.stroke} strokeOpacity={colors.strokeOpacity} strokeWidth="3" opacity={0.95}>
      {FLAKES.map((flake) => {
        const p = phase(t, flake.dur, flake.delay)
        const dx = keyframes([[0, 0], [0.5, flake.drift], [1, -0.6 * flake.drift]], p)
        const dy = keyframes([[0, 0], [0.5, 420], [1, 880]], p)
        return <Circle key={flake.x} cx={flake.x + dx} cy={-110 + dy} r={flake.r * 2.4} />
      })}
    </G>
  )
}

const HAT_HEADROOM = 80

// Gorro de Papá Noel sobre la cabeza: el ala blanca sobre la cara, apoyada encima de las cejas, inclinado 9° con la punta y el pompón cayendo hacia atrás. Va por encima de la letra y por debajo de la cara y los brazos
const SantaHat = () => (
  <G transform="translate(736 -8) scale(-1.1 1.1) rotate(9)">
    <Path
      d="M-78 -8 C-76 -78 -26 -132 38 -126 C82 -122 112 -98 110 -66 C98 -80 74 -80 62 -62 C52 -46 54 -26 58 -8 Z"
      fill="#a81c2e"
      stroke="#6e0e1c"
      strokeWidth="4"
      strokeLinejoin="round"
    />
    <Path d="M-52 -20 C-50 -64 -26 -98 8 -110 C-10 -80 -8 -48 2 -16 Z" fill="#d13d52" opacity={0.5} />
    <Circle cx="110" cy="-60" r="26" fill="#ffffff" stroke="#d9dbf2" strokeWidth="4" />
    <Path
      d="M-96 -6 C-96 -24 -78 -30 -50 -28 L52 -28 C82 -30 96 -24 96 -6 C96 12 82 20 52 18 L-50 18 C-78 20 -96 12 -96 -6 Z"
      fill="#ffffff"
      stroke="#d9dbf2"
      strokeWidth="4"
      strokeLinejoin="round"
    />
  </G>
)

const Decorations = ({ sparks, snow, dark, t }) => (
  <>
    <Ellipse cx="590" cy="655" rx="330" ry="22" fill="#1b1b63" opacity={mix(0.2, 0.12, swing(phase(t, 3.2)))} transform={scaleAt(mix(1, 0.85, swing(phase(t, 3.2))), 1, 590, 655)} />
    {snow ? <Snow t={t} dark={dark} /> : null}
    {sparks
      ? SPARKS.map((spark) => {
          const k = swing(phase(t, 2.8, spark.delay))
          const s = spark.scale * mix(0.35, 1, k)
          return (
            <G key={`${spark.x}-${spark.y}`} transform={`translate(${spark.x} ${spark.y}) scale(${s}) rotate(${30 * k})`} opacity={mix(0.15, 1, k)}>
              <Path d={SPARKLE} fill={spark.fill} />
            </G>
          )
        })
      : null}
  </>
)

const ROUND = { x: 840, y: 170, r: 270 }
const ROUND_VIEW = `${ROUND.x - ROUND.r} ${ROUND.y - ROUND.r} ${ROUND.r * 2} ${ROUND.r * 2}`

// Cuerpo: flota y se inclina según el estado (.bl-body y .tilt del CSS)
const bodyTransform = (mode, t) => {
  const float = -14 * swing(phase(t, mode === 'talk' ? 1.3 : 3.2))
  const tilt = mode === 'think' ? -3 : mode === 'listen' ? 3.5 : 0
  return `translate(0 ${float}) ${rotateAt(tilt, 590, 600)}`
}

// Reloj de las animaciones. `moving` = el reloj corre (animado y sin «reducir movimiento»); la nieve solo sale así
const useAvatarClock = (animated) => {
  const [clock, setClock] = useState({ t: 0, moving: false })
  useEffect(() => {
    if (!animated) return undefined
    let active = true
    let timer = null
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (!active || reduce) return
        const start = Date.now()
        timer = setInterval(() => setClock({ t: (Date.now() - start) / 1000, moving: true }), TICK_MS)
      })
      .catch(() => {})
    return () => {
      active = false
      clearInterval(timer)
      setClock((prev) => (prev.moving ? { t: prev.t, moving: false } : prev))
    }
  }, [animated])
  return clock
}

const useIdleWave = (state, enabled) => {
  const [waving, setWaving] = useState(false)
  useEffect(() => {
    if (state !== 'idle' || !enabled) return undefined
    let stop = null
    const every = setInterval(() => {
      setWaving(true)
      stop = setTimeout(() => setWaving(false), IDLE_WAVE_FOR)
    }, IDLE_WAVE_EVERY)
    return () => {
      clearInterval(every)
      clearTimeout(stop)
      setWaving(false)
    }
  }, [state, enabled])
  return waving
}

const AssistantAvatar = ({ state = 'idle', size = 64, idleWave = true, round = false, animated = true, decorations, snow, title = 'Blessi', decorative = false }) => {
  const id = `bl${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const waving = useIdleWave(state, idleWave && animated)
  const mode = waving ? 'wave' : state
  const { t, moving } = useAvatarClock(animated)
  // Instante en que empezó el estado actual (para el "pop" de los brazos)
  const [changedAt, setChangedAt] = useState({ mode, t })
  if (changedAt.mode !== mode) setChangedAt({ mode, t })
  const since = animated ? Math.max(0, t - changedAt.t) : 1
  const dark = useTheme().theme.isDark
  const showDecor = !round && (decorations ?? size >= DECORATIONS_FROM)
  // Temporada: gorro en el avatar sin recorte; nieve solo con decoraciones y con el reloj andando (no con «reducir movimiento»)
  const season = !round && isChristmas()
  // El gorro sobresale por arriba de la B (y más cuando flota o saluda): en temporada el lienzo gana espacio arriba para que no se corte
  const headroom = season ? HAT_HEADROOM : 0
  const height = round ? size : Math.round((size * (VIEW_HEIGHT + headroom)) / VIEW_WIDTH)
  const body = bodyTransform(mode, t)

  return (
    <Svg
      width={size}
      height={height}
      viewBox={round ? ROUND_VIEW : `90 ${-100 - headroom} ${VIEW_WIDTH} ${VIEW_HEIGHT + headroom}`}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={decorative ? undefined : title}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'auto'}
      style={{ overflow: 'visible' }}
    >
      <AvatarDefs id={id} round={round} />
      {round ? (
        <>
          {/* Redondo: fondo blanco, sin borde (como la web), sin gorro ni nieve */}
          <Circle cx={ROUND.x} cy={ROUND.y} r={ROUND.r} fill="#ffffff" />
          <G clipPath={`url(#${id}-clip)`}>
            <G transform={body}>
              <Letter id={id} mode={mode} t={t} round dark={dark} />
            </G>
          </G>
          <G transform={body}>
            <Arms id={id} mode={mode} t={t} since={since} />
            <Reactions mode={mode} t={t} />
          </G>
        </>
      ) : (
        <>
          <Decorations sparks={showDecor} snow={(snow ?? showDecor) && season && moving} dark={dark} t={t} />
          <G transform={body}>
            <Letter id={id} mode={mode} t={t} dark={dark} withFace={!season} />
            {season ? <SantaHat /> : null}
            {season ? <Face id={id} mode={mode} t={t} /> : null}
            <Arms id={id} mode={mode} t={t} since={since} />
            <Reactions mode={mode} t={t} />
          </G>
        </>
      )}
    </Svg>
  )
}

export default AssistantAvatar
