import { useState } from 'react'
import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import PressableScale from '../PressableScale'

/**
 * Los lotes que Kanri no pudo convertir en tarjeta, con el motivo de cada uno. Hasta 10 se ven en el mensaje; con más
 * queda solo el título y un botón para verlos. Cada lote va en su propia línea (lote y proceso arriba, motivo debajo),
 * sin tabla: así nada se corta en pantalla angosta.
 */
export const INLINE_MAX = 10

const makeStyles = (t) => ({
  card: { marginTop: 8, borderRadius: radius.card, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: t.tints.amber.bg },
  title: { flex: 1, fontFamily: font.interBold, fontSize: 14, color: t.tints.amber.fg },
  row: { paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: t.border, gap: 2 },
  lot: { fontFamily: font.montserratBold, fontSize: 13.5, color: t.textEmphasis },
  reason: { fontFamily: font.inter, fontSize: 13, color: t.text },
})

const FailureList = ({ rows }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const long = rows.length > INLINE_MAX
  const [open, setOpen] = useState(!long)
  const title = rows.length === 1 ? '1 lote no se pudo preparar' : `${rows.length} lotes no se pudieron preparar`

  return (
    <View style={styles.card}>
      <PressableScale scaleTo={0.99} style={styles.head} disabled={!long} onPress={() => setOpen((value) => !value)} accessibilityRole={long ? 'button' : 'text'} accessibilityState={long ? { expanded: open } : undefined}>
        <Feather name="alert-triangle" size={17} color={theme.tints.amber.fg} />
        <Text style={styles.title}>{title}</Text>
        {long ? <Feather name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.tints.amber.fg} /> : null}
      </PressableScale>
      {open
        ? rows.map((row, index) => (
            <View key={`${row.reference}-${row.process}-${index}`} style={styles.row}>
              <Text style={styles.lot}>
                {row.reference}
                {row.process ? ` · ${row.process}` : ''}
              </Text>
              <Text style={styles.reason}>{row.reason}</Text>
            </View>
          ))
        : null}
    </View>
  )
}

export default FailureList
