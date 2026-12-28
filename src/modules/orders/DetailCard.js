import { Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import MoreDots from '../../components/MoreDots'
import PressableScale from '../../components/PressableScale'
import SizeTable from '../../components/SizeTable'
import StatusPill from '../../components/StatusPill'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, size } from '../../theme/layout'
import Check from './Check'
import { STATUS_TONES, plural, sum } from './order'

/**
 * Referencia de un pedido con sus unidades por talla.
 *
 * @param {string} code
 * @param {string} [warehouse]
 * @param {string} [status] - sin él (el pedido no se ha guardado) muestra las unidades
 * @param {{ sizes, quantities }} item
 * @param {string[]} [errors] - lo que respondió el servidor sobre esta referencia
 * @param {Function} [onPress] - editar o ver sus acciones
 * @param {Function} [onRemove]
 * @param {string} [category]
 * @param {{ on: boolean, disabled: boolean, onPress: Function }} [check] - casilla para marcarla
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, borderWidth: 1.5, borderColor: 'transparent', padding: 14, gap: 10, ...cardShadow },
  invalid: { borderColor: t.danger },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  body: { flex: 1, gap: 2 },
  code: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  text: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  remove: { width: size.touch, height: size.touch, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center', backgroundColor: t.dangerSoft },
  error: { flexDirection: 'row', gap: 6 },
  errorText: { flex: 1, fontFamily: font.inter, fontSize: 13, lineHeight: 18, color: t.danger },
})

const DetailCard = ({ code, warehouse, status, item, errors = [], category, check, onPress, onRemove }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const units = plural(sum(item.quantities), 'unidad', 'unidades')
  return (
    <PressableScale scaleTo={0.985} style={[styles.card, errors.length > 0 && styles.invalid]} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}>
      <View style={styles.head}>
        {check ? <Check label={`Marcar ${code}`} {...check} /> : null}
        <View style={styles.body}>
          <Text style={styles.code}>{code}</Text>
          <Text style={styles.text}>{[units, warehouse].filter(Boolean).join(' · ')}</Text>
          {category ? <Text style={styles.text}>{category}</Text> : null}
        </View>
        {status ? <StatusPill label={status} tone={STATUS_TONES[status]} /> : null}
        {onRemove ? (
          <Pressable style={styles.remove} onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Quitar ${code}`}>
            <Feather name="trash-2" size={18} color={theme.danger} />
          </Pressable>
        ) : onPress ? (
          <MoreDots />
        ) : null}
      </View>
      <SizeTable sizes={item.sizes} rows={[{ key: 'ordered', label: 'Pedido', values: item.quantities }]} labelWidth={72} />
      {errors.map((message) => (
        <View key={message} style={styles.error}>
          <Feather name="alert-circle" size={15} color={theme.danger} />
          <Text style={styles.errorText}>{message}</Text>
        </View>
      ))}
    </PressableScale>
  )
}

export default DetailCard
