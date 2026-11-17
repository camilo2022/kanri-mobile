import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import Gradient from '../../components/Gradient'
import PressableScale from '../../components/PressableScale'
import CardHead from './CardHead'
import { formatNumber } from './workstationModel'

const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.lg, padding: 16, gap: 12, ...cardShadow },
  option: { borderRadius: radius.card, overflow: 'hidden' },
  optionBody: { padding: 14, gap: 4 },
  optionTitle: { fontFamily: font.montserratBold, fontSize: 15, color: t.onBrand },
  optionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  optionText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.onBrandMuted, lineHeight: 18 },
  disabled: { opacity: 0.6 },
})

/**
 * "¿Qué grupo eres?" (GroupPicker de la web): el lote está programado en el puesto para varios grupos (`scanned.groups`)
 * y la tablet elige el suyo. Cada opción muestra el número de grupo, la hora de inicio, sus personas y la meta. Al
 * tocar una se vuelve a leer la ficha con ese grupo (`onPick(group.id)`).
 */
const GroupPicker = ({ groups = [], busy, onPick }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.card}>
      <CardHead icon="users" title="¿Qué grupo eres?" subtitle="Este lote está programado para varios grupos en el puesto." />
      {groups.map((group, index) => (
        <PressableScale
          key={group.id}
          style={[styles.option, busy && styles.disabled]}
          disabled={busy}
          onPress={() => onPick(group.id)}
          accessibilityRole="button"
          accessibilityLabel={`Grupo ${index + 1}`}
        >
          <Gradient colors={theme.gradients.brand} direction="diagonal" style={styles.optionBody}>
            <Text style={styles.optionTitle}>
              GRUPO {index + 1} · {group.start}
            </Text>
            <View style={styles.optionRow}>
              <Feather name="users" size={14} color={theme.onBrandMuted} style={{ marginTop: 2 }} />
              <Text style={styles.optionText}>{(group.employees ?? []).map((employee) => employee.name).join(', ')}</Text>
            </View>
            {group.units !== null && group.units !== undefined ? (
              <Text style={styles.optionText}>Meta: {formatNumber(group.units)} unidades</Text>
            ) : null}
          </Gradient>
        </PressableScale>
      ))}
    </View>
  )
}

export default GroupPicker
