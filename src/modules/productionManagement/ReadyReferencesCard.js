import { useState } from 'react'
import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import PressableScale from '../../components/PressableScale'
import { readyGroups, reprogramGroups } from './productionModel'
import Appear from '../../components/Appear'

/**
 * "Por programar" y "Por reprogramar" (botones Programar y Reprogramar de la web). Con `variant="ready"` muestra los
 * lotes listos para recibir fecha; con `variant="reprogram"`, los que tenían fecha y no se trabajaron
 * (`unworked_dates` con status 'unworked'). Ambos agrupados por proceso de Gestión. Es una tarjeta plegable; al
 * tocar un lote se filtra la lista de fichas por esa referencia (`onPick`) y al tocarlo otra vez se quita el filtro.
 * Si no hay nada que mostrar no aparece.
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 10, ...cardShadow },
  cardReprogram: { borderLeftWidth: 4, borderLeftColor: t.danger },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  badge: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: t.danger },
  badgeText: { fontFamily: font.interBold, fontSize: 12, color: t.onBrand },
  group: { borderWidth: 1, borderColor: t.border, borderRadius: 12, padding: 10, gap: 8, backgroundColor: t.bg },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupName: { flex: 1, fontFamily: font.interSemi, fontSize: 13, color: t.textEmphasis },
  groupCount: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  codes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  code: { minHeight: 36, paddingHorizontal: 12, borderRadius: radius.chip, borderWidth: 1, borderColor: t.border, justifyContent: 'center', backgroundColor: t.surface },
  codeActive: { borderColor: t.primary, backgroundColor: t.infoSoft },
  codeText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.textEmphasis },
})

const ReadyReferencesCard = ({ variant = 'ready', readyReferences, unworkedDates, search, onPick }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [open, setOpen] = useState(false)
  const [openProcess, setOpenProcess] = useState(null)
  const reprogram = variant === 'reprogram'
  const { groups, total } = reprogram ? reprogramGroups(readyReferences, unworkedDates) : readyGroups(readyReferences)
  const title = reprogram ? 'Por reprogramar' : 'Por programar'

  if (!total) return null

  return (
    <View style={[styles.card, reprogram && styles.cardReprogram]}>
      <PressableScale style={styles.head} onPress={() => setOpen((value) => !value)} accessibilityRole="button" accessibilityLabel={title}>
        <Feather name={reprogram ? 'rotate-ccw' : 'calendar'} size={18} color={reprogram ? theme.danger : theme.navyText} />
        <Text style={styles.title}>{title}</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{total}</Text>
        </View>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.gray500} />
      </PressableScale>
      {open
        ? groups.map((group) => {
            const expanded = openProcess === group.processId && group.items.length > 0
            return (
              <View key={group.processId} style={[styles.group, group.items.length === 0 && { opacity: 0.5 }]}>
                <PressableScale
                  style={styles.groupHead}
                  disabled={group.items.length === 0}
                  onPress={() => setOpenProcess(expanded ? null : group.processId)}
                  accessibilityRole="button"
                >
                  <Text style={styles.groupName}>{group.process}</Text>
                  <Text style={styles.groupCount}>
                    {group.items.length} {group.items.length === 1 ? 'referencia' : 'referencias'}
                  </Text>
                  <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={theme.gray500} />
                </PressableScale>
                <Appear visible={expanded} style={styles.codes}>
                  {group.items.map((item) => (
                    <PressableScale
                      key={item.key}
                      style={[styles.code, search === item.code && styles.codeActive]}
                      onPress={() => onPick(search === item.code ? '' : item.code)}
                      accessibilityRole="button"
                      accessibilityLabel={`Filtrar por ${item.code}`}
                    >
                      <Text style={styles.codeText}>{item.label}</Text>
                    </PressableScale>
                  ))}
                </Appear>
              </View>
            )
          })
        : null}
    </View>
  )
}

export default ReadyReferencesCard
