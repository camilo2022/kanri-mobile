import { useState } from 'react'
import { Text, View } from 'react-native'
import { DateField, FieldLabel, InputField } from '../../components/forms'
import FilterChips from '../../components/FilterChips'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { DISPATCH_TYPES, IMMEDIATE, toOptions } from './order'

/**
 * Cuándo se despacha el pedido y la observación del vendedor; igual al crear y al editar.
 *
 * @param {Object} values - { dispatch_type, dispatch_date, observation_seller }
 * @param {Function} onChange - (cambios) => void
 * @param {Function} errorsOf - (campo) => mensajes
 */
const makeStyles = (t) => ({
  group: { marginBottom: 16 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 4 },
  counter: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, textAlign: 'right', marginTop: -10 },
})

const DispatchFields = ({ values, onChange, errorsOf }) => {
  const styles = useStyles(makeStyles)
  const [today] = useState(() => new Date())
  const { dispatch_type: type, dispatch_date: date, observation_seller: observation } = values
  return (
    <>
      <View style={styles.group}>
        <FieldLabel icon="truck" label="Tipo de despacho" required />
        <FilterChips options={toOptions(DISPATCH_TYPES)} value={type} onChange={(next) => onChange({ dispatch_type: next, dispatch_date: next === IMMEDIATE ? '' : date })} />
        {errorsOf('dispatch_type').map((message) => (
          <Text key={message} style={styles.error}>
            {message}
          </Text>
        ))}
      </View>
      {type === IMMEDIATE ? null : (
        <DateField label={`${type} del`} required value={date} onChange={(next) => onChange({ dispatch_date: next })} errors={errorsOf('dispatch_date')} minimumDate={today} />
      )}
      <InputField
        icon="message-square"
        label="Observación (opcional)"
        value={observation}
        onChangeText={(next) => onChange({ observation_seller: next })}
        errors={errorsOf('observation_seller')}
        autoCapitalize="sentences"
        maxLength={1000}
        multiline
        placeholder="Escribe lo que deben saber del pedido"
      />
      <Text style={styles.counter}>{(observation ?? '').length}/1000</Text>
    </>
  )
}

export default DispatchFields
