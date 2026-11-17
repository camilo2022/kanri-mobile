import { Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import PriorityPill from './PriorityPill'

/**
 * Prioridad de la orden: el nivel sale de los criterios marcados (las reglas y los niveles vienen del backend). Las
 * barras usan el color de cada nivel que manda el backend, no colores fijos. Tocar un criterio lo marca o desmarca
 * y recalcula el nivel en la pantalla que lo usa.
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, marginBottom: 14, ...cardShadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  title: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  noLevel: { fontFamily: font.inter, fontSize: 13, color: t.gray500 },
  bars: { flexDirection: 'row', gap: 6 },
  bar: { height: 8, borderRadius: 4, backgroundColor: t.gray300, alignSelf: 'stretch' },
  barCurrent: { height: 12, borderRadius: 6 },
  levelHit: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 28 },
  levelNumber: { fontFamily: font.poppinsSemi, fontSize: 11, color: t.gray500 },
  levelText: { fontFamily: font.interSemi, fontSize: 12, marginTop: 8 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 10 },
  check: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.border,
    marginTop: 8,
  },
  checkOn: { backgroundColor: t.infoSoft, borderColor: t.navyText },
  checkLabel: { flex: 1, fontFamily: font.inter, fontSize: 14, color: t.gray700 },
  checkLabelOn: { fontFamily: font.interSemi, color: t.textEmphasis },
  errorText: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 8 },
  disabled: { opacity: 0.6 },
})

const PriorityEditor = ({ checks, selected, level, levels = [], errors = [], readOnly, onToggle, onPickLevel }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const currentLevel = levels.find((item) => item.value === level)
  const sorted = [...levels].sort((a, b) => a.value - b.value)

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Feather name="alert-octagon" size={16} color={theme.navyText} />
        <Text style={styles.title}>Prioridad</Text>
        {currentLevel ? <PriorityPill level={currentLevel} /> : <Text style={styles.noLevel}>Sin prioridad</Text>}
      </View>

      {/* Una barra por nivel, encendidas hasta el nivel actual. Con `onPickLevel` (como las estrellas de la web) se
          toca un nivel para asignarlo directamente, sin pasar por los criterios. */}
      <View style={styles.bars}>
        {sorted.map((item) => {
          const on = item.value <= level
          const current = item.value === level
          return (
            <Pressable
              key={item.value}
              disabled={readOnly || !onPickLevel}
              onPress={() => onPickLevel?.(item.value)}
              hitSlop={8}
              style={styles.levelHit}
              accessibilityRole={onPickLevel ? 'button' : undefined}
              accessibilityLabel={`Asignar prioridad ${item.value} de ${sorted.length}`}
            >
              <View style={[styles.bar, on && { backgroundColor: item.color }, current && styles.barCurrent]} />
              {onPickLevel ? <Text style={[styles.levelNumber, current && { color: item.color }]}>{item.value}</Text> : null}
            </Pressable>
          )
        })}
      </View>
      {currentLevel ? (
        <Text style={[styles.levelText, { color: currentLevel.color }]}>
          Nivel {currentLevel.value} - {currentLevel.label}
        </Text>
      ) : null}

      <Text style={styles.hint}>
        {onPickLevel
          ? 'Toca un nivel para asignarlo directamente, o marca los criterios para calcularlo automáticamente.'
          : 'Selecciona los criterios. La prioridad se calcula automáticamente según lo marcado.'}
      </Text>

      {Object.values(checks).map((item) => {
        const on = !!selected[item.value]
        return (
          <Pressable
            key={item.value}
            disabled={readOnly}
            onPress={() => onToggle(item.value)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled: readOnly }}
            style={[styles.check, on && styles.checkOn, readOnly && styles.disabled]}
          >
            <Feather name={on ? 'check-square' : 'square'} size={20} color={on ? theme.navyText : theme.gray400} />
            <Text style={[styles.checkLabel, on && styles.checkLabelOn]}>{item.label}</Text>
          </Pressable>
        )
      })}

      {errors.map((message, index) => (
        <Text key={index} style={styles.errorText}>
          {message}
        </Text>
      ))}
    </View>
  )
}

export default PriorityEditor
