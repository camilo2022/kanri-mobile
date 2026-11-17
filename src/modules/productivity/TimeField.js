import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import DateTimeHost from '../../components/DateTimeHost'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { FieldLabel } from '../../components/forms'

const makeStyles = (t) => ({
  group: { marginBottom: 16 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: t.isDark ? t.tertiaryBg : t.gray50,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  invalid: { borderColor: t.danger },
  value: { flex: 1, fontFamily: font.montserrat, fontSize: 15, color: t.textEmphasis },
  placeholder: { color: t.gray400 },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  feedbackText: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
})

// Hora de la lista de la web: se muestra "HH:MM" (como lo guarda el backend) y se elige con el selector nativo
const toDate = (value) => {
  const date = new Date()
  if (value) {
    const [hours, minutes] = value.split(':').map(Number)
    date.setHours(hours || 0, minutes || 0, 0, 0)
  }
  return date
}

const pad = (number) => String(number).padStart(2, '0')

export const TimeField = ({ icon = 'clock', label, required, errors, value, onChange, disabled = false }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [open, setOpen] = useState(false)
  const list = Array.isArray(errors) ? errors : errors ? [errors] : []

  const handle = (selected) => onChange(`${pad(selected.getHours())}:${pad(selected.getMinutes())}`)

  return (
    <View style={[styles.group, disabled && { opacity: 0.6 }]} pointerEvents={disabled ? 'none' : 'auto'}>
      <FieldLabel icon={icon} label={label} required={required} />
      <Pressable style={[styles.box, list.length > 0 && styles.invalid]} onPress={() => setOpen(true)}>
        <Text style={[styles.value, !value && styles.placeholder]}>{value || 'HH:MM'}</Text>
        <Feather name="clock" size={16} color={theme.gray500} />
      </Pressable>
      <DateTimeHost open={open} mode="time" value={toDate(value)} onPick={handle} onClose={() => setOpen(false)} />
      {list.map((message, index) => (
        <View key={index} style={styles.feedback}>
          <Feather name="alert-circle" size={13} color={theme.danger} />
          <Text style={styles.feedbackText}>{message}</Text>
        </View>
      ))}
    </View>
  )
}

export default TimeField
