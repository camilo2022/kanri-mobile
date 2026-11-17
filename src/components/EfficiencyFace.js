import { useEffect, useState } from 'react'
import { Animated, Easing, Platform } from 'react-native'
import Svg, { Circle, G, Path, Rect } from 'react-native-svg'

/**
 * Carita de eficiencia: los mismos dibujos y colores de `EfficiencyFace.js` de la web (kanri-frontend), en SVG, con
 * las mismas animaciones de sus estilos (`.ws-face-*` de style.scss): entra con un salto (ws-face-pop), parpadea cada
 * pocos segundos, en `high` y `super` balancea suave y las chispas titilan (en `super` son amarillas y la cara hace el
 * "¡wow!": salta y gira un poco al entrar). `level` sale de `efficiencyLevel` (modules/dashboards/shiftDashboard.js):
 * super, high, medium, low o zero. Los colores son fijos a propósito (son la identidad de cada nivel, igual que en la web).
 *
 * @param {'super'|'high'|'medium'|'low'|'zero'} level
 * @param {number} [size] - Lado en puntos (56 por defecto)
 * @param {boolean} [animated] - false para caritas pequeñas en celdas (sin salto, parpadeo ni chispas animadas)
 * @param {number|string} [bump] - Cambia este valor para que la carita vuelva a saltar (por ejemplo, con cada +1)
 */
const FACES = {
  super: {
    fill: '#2f7cf6',
    dark: '#1546b3',
    brows: ['M19 19 Q29 8 40 16', 'M60 16 Q71 8 81 19'],
    mouth: 'M30 64 Q50 94 70 64 Z',
    mouthFill: true,
  },
  high: {
    fill: '#7cc242',
    dark: '#4a8f22',
    brows: ['M20 27 Q29 19 39 25', 'M61 25 Q71 19 80 27'],
    mouth: 'M30 70 Q50 89 70 70',
  },
  medium: {
    fill: '#fbbf24',
    dark: '#b7860c',
    brows: ['M19 26 H40', 'M60 26 H81'],
    mouth: 'M35 72 H65',
  },
  low: {
    fill: '#e02a2a',
    dark: '#951212',
    brows: ['M21 19 L41 29', 'M59 29 L79 19'],
    mouth: 'M32 79 Q50 63 68 79',
  },
  zero: {
    fill: '#8f74df',
    dark: '#6247c4',
    brows: ['M22 23 Q30 16 39 21', 'M61 21 Q70 16 78 23'],
    mouth: 'M44 74 H56',
  },
}

const SPARKS = [
  'M2 14 L5 21 L12 24 L5 27 L2 34 L-1 27 L-8 24 L-1 21 Z',
  'M98 2 L100 7 L105 9 L100 11 L98 16 L96 11 L91 9 L96 7 Z',
  'M100 78 L103 85 L110 88 L103 91 L100 98 L97 91 L90 88 L97 85 Z',
]

// Las chispas de `super` son amarillas (.ws-face-super .ws-face-spark de la web)
const SPARK_FILL = { high: '#fff', super: '#fde047' }

const NATIVE = Platform.OS !== 'web'
const AnimatedG = Animated.createAnimatedComponent(G)
const AnimatedRect = Animated.createAnimatedComponent(Rect)

// Párpados: un rectángulo del color de la cara que baja sobre cada ojo (los ojos van de y=33 a y=59)
const EYE_TOP = 33
const EYE_HEIGHT = 27

const EfficiencyFace = ({ level = 'zero', size = 56, animated = true, bump }) => {
  const face = FACES[level] ?? FACES.zero
  const happy = level === 'high' || level === 'super'
  // Valores animados en estado perezoso (misma convención que PressableScale): se crean una sola vez
  const [bob] = useState(() => new Animated.Value(0))
  const [pop] = useState(() => new Animated.Value(animated ? 0 : 1))
  const [wow] = useState(() => new Animated.Value(0))
  const [blink] = useState(() => new Animated.Value(0))
  const [sparks] = useState(() => SPARKS.map(() => new Animated.Value(animated ? 0 : 1)))

  // Salto de entrada (ws-face-pop) y, en super, el "¡wow!" (ws-face-wow): cada vez que cambia el nivel o llega un bump
  useEffect(() => {
    if (!animated) return undefined
    pop.setValue(0.6)
    wow.setValue(0)
    const entrance = Animated.sequence([
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 60, useNativeDriver: NATIVE }),
      ...(level === 'super'
        ? [Animated.timing(wow, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE })]
        : []),
    ])
    entrance.start()
    return () => entrance.stop()
  }, [animated, level, bump, pop, wow])

  // Balanceo suave continuo en high y super
  useEffect(() => {
    if (!animated || !happy) return undefined
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
        Animated.timing(bob, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [animated, happy, bob])

  // Parpadeo: los párpados bajan y suben rápido cada ~3,8 s (props del SVG: sin driver nativo)
  useEffect(() => {
    if (!animated) return undefined
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(3800),
        Animated.timing(blink, { toValue: 1, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.timing(blink, { toValue: 0, duration: 140, easing: Easing.in(Easing.quad), useNativeDriver: false }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [animated, blink])

  // Chispas que aparecen escalonadas y titilan (ws-face-spark), solo en high y super
  useEffect(() => {
    if (!animated || !happy) return undefined
    const loops = sparks.map((spark, index) => {
      spark.setValue(0)
      const loop = Animated.loop(
        Animated.sequence([
          Animated.delay(450 + index * 200),
          Animated.timing(spark, { toValue: 1, duration: 500, easing: Easing.out(Easing.quad), useNativeDriver: false }),
          Animated.timing(spark, { toValue: 0.35, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
          Animated.timing(spark, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
          Animated.timing(spark, { toValue: 0, duration: 400, easing: Easing.in(Easing.quad), useNativeDriver: false }),
        ]),
      )
      loop.start()
      return loop
    })
    return () => loops.forEach((loop) => loop.stop())
  }, [animated, happy, level, sparks])

  const translateY = Animated.add(
    bob.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.04] }),
    wow.interpolate({ inputRange: [0, 0.2, 0.4, 0.6, 1], outputRange: [0, -size * 0.1, 0, -size * 0.06, 0] }),
  )
  const rotate = wow.interpolate({ inputRange: [0, 0.2, 0.4, 0.6, 1], outputRange: ['0deg', '-8deg', '6deg', '-4deg', '0deg'] })
  const lidHeight = blink.interpolate({ inputRange: [0, 1], outputRange: [0, EYE_HEIGHT] })

  return (
    <Animated.View style={{ width: size, height: size, transform: [{ translateY }, { scale: pop }, { rotate }] }}>
      <Svg width={size} height={size} viewBox="-10 -10 120 120">
        {happy
          ? SPARKS.map((d, index) => (
              <AnimatedG key={d} opacity={animated ? sparks[index] : 1}>
                <Path d={d} fill={SPARK_FILL[level]} />
              </AnimatedG>
            ))
          : null}
        <Circle cx="50" cy="50" r="47" fill={face.fill} stroke="#fff" strokeWidth="4" />
        {[33, 67].map((x) => (
          <G key={x}>
            <Circle cx={x} cy="46" r="13" fill="#fff" />
            <Circle cx={x + 1} cy="45" r="7.5" fill="#141a2e" />
            <Circle cx={x + 3.5} cy="42" r="2.5" fill="#fff" />
            {animated ? <AnimatedRect x={x - 14} y={EYE_TOP} width={28} height={lidHeight} fill={face.fill} /> : null}
          </G>
        ))}
        {face.brows.map((d) => (
          <Path key={d} d={d} fill="none" stroke={face.dark} strokeWidth={level === 'medium' ? 6 : 5} strokeLinecap="round" />
        ))}
        <Path d={face.mouth} fill={face.mouthFill ? face.dark : 'none'} stroke={face.dark} strokeWidth="5" strokeLinecap="round" />
      </Svg>
    </Animated.View>
  )
}

export default EfficiencyFace
