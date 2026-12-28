import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { formatDateTime } from '../visits/visit'
import { stepsOf } from './dispatch'

/** Recorrido de la orden de despacho, de arriba abajo: cada paso con quién lo hizo y cuándo. */
const DOT = 34

const makeStyles = (t) => ({
  step: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: t.gray100 },
  done: { backgroundColor: t.success },
  current: { backgroundColor: t.blue },
  cancelled: { backgroundColor: t.danger },
  line: { flex: 1, width: 2, minHeight: 14, backgroundColor: t.border },
  lineDone: { backgroundColor: t.success },
  body: { flex: 1, paddingBottom: 14, minHeight: DOT, justifyContent: 'center' },
  name: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  next: { fontFamily: font.montserrat, color: t.textMuted },
  text: { fontFamily: font.inter, fontSize: 12, lineHeight: 17, color: t.textMuted },
})

const STATE_LABELS = { done: 'hecho', current: 'paso actual', next: 'pendiente', cancelled: 'cancelada' }

const Steps = ({ order }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const steps = stepsOf(order)
  return steps.map((step, index) => (
    <View key={step.status} style={styles.step} accessible accessibilityLabel={[step.status, STATE_LABELS[step.state], step.by, formatDateTime(step.at)].filter(Boolean).join(', ')}>
      <View style={styles.rail}>
        <View style={[styles.dot, styles[step.state]]}>
          <Feather name={step.state === 'done' ? 'check' : step.icon} size={16} color={step.state === 'next' ? theme.gray500 : theme.onBrand} />
        </View>
        {index < steps.length - 1 ? <View style={[styles.line, step.state === 'done' && styles.lineDone]} /> : null}
      </View>
      <View style={styles.body}>
        <Text style={[styles.name, step.state === 'next' && styles.next]}>{step.status}</Text>
        {step.by || step.at ? <Text style={styles.text}>{[step.by, formatDateTime(step.at)].filter(Boolean).join(' · ')}</Text> : null}
      </View>
    </View>
  ))
}

export default Steps
