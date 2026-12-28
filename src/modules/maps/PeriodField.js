import { View } from 'react-native'
import FilterChips from '../../components/FilterChips'
import { DateField, FieldLabel } from '../../components/forms'
import { PERIOD_LABELS, datesOf } from './period'

/** Periodo de un mapa: fichas y, con "Elegir fechas", los dos calendarios. `options`: claves de PERIOD_LABELS. */
const PeriodField = ({ options, value, onChange, required = false }) => (
  <View style={{ marginBottom: value.period === 'range' ? 0 : 16 }}>
    <FieldLabel icon="calendar" label="Fechas" required={required} />
    <FilterChips options={options.map((period) => ({ value: period, label: PERIOD_LABELS[period] }))} value={value.period} onChange={(period) => onChange({ period, ...datesOf(period, value) })} />
    {value.period === 'range' ? (
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
        <View style={{ flex: 1 }}>
          <DateField label="Desde" required={required} value={value.from} onChange={(from) => onChange({ from })} />
        </View>
        <View style={{ flex: 1 }}>
          <DateField label="Hasta" required={required} value={value.to} onChange={(to) => onChange({ to })} />
        </View>
      </View>
    ) : null}
  </View>
)

export default PeriodField
