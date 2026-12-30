import { Text, View } from 'react-native'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import Button from '../../components/Button'
import { DateField, InputField, SwitchField } from '../../components/forms'
import MultiSelectField from '../../components/MultiSelectField'
import { typologyOptionsOf } from './scheduleModel'

/**
 * Filtros del cronograma: rango de fechas (obligatorio, como en el backend; si van al revés se intercambian),
 * select múltiple de procesos (sin selección = todos), select múltiple de tipologías de los procesos elegidos (se
 * aplica al instante, como la web), buscador por referencia (al instante, sobre lo ya consultado) y "Agrupar por tipología". El botón "Consultar" aplica fechas y procesos, igual
 * que el ícono de filtro de la web.
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 4, ...cardShadow },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 8 },
  submit: { marginTop: 14 },
})

const ScheduleFilters = ({
  startDate,
  endDate,
  onStartDate,
  onEndDate,
  processes,
  processIds,
  onProcessIds,
  typologyKeys = [],
  onTypologyKeys,
  reference,
  onReference,
  grouped,
  onGrouped,
  errors = {},
  loading,
  onSearch,
}) => {
  const styles = useStyles(makeStyles)
  const typologyOptions = typologyOptionsOf(processes, processIds)
  const single = processIds.length === 1 ? processes.find((process) => Number(process.id) === Number(processIds[0])) : null
  const singleName = single ? `${single.name.charAt(0)}${single.name.slice(1).toLowerCase()}` : ''

  // Al quitar un proceso se quitan las tipologías elegidas de ese proceso (como la web)
  const changeProcesses = (ids) => {
    onProcessIds(ids)
    onTypologyKeys?.(typologyKeys.filter((key) => ids.map(String).includes(String(key).split('_')[0])))
  }

  return (
    <View style={styles.card}>
      <DateField icon="calendar" label="Fecha de inicio" required errors={errors.start_date} value={startDate} onChange={onStartDate} />
      <DateField icon="calendar" label="Fecha de fin" required errors={errors.end_date} value={endDate} onChange={onEndDate} />

      {processes.length ? (
        <MultiSelectField
          icon="git-branch"
          label="Proceso"
          value={processIds}
          onChange={changeProcesses}
          options={processes.map((process) => ({ label: process.name, value: process.id }))}
          placeholder="Todos los procesos"
        />
      ) : (
        <Text style={styles.hint}>No hay procesos de producción para filtrar.</Text>
      )}

      {processIds.length === 0 ? (
        <Text style={styles.hint}>Tipología: elige un proceso para filtrar por sus tipologías.</Text>
      ) : typologyOptions.length ? (
        <MultiSelectField
          icon="tag"
          label={single ? `Tipología (${singleName})` : 'Tipología'}
          value={typologyKeys}
          onChange={onTypologyKeys}
          options={typologyOptions}
          placeholder="Todas las tipologías"
        />
      ) : (
        <Text style={styles.hint}>Sin tipologías para los procesos elegidos.</Text>
      )}

      <InputField
        icon="search"
        label="Referencia"
        value={reference}
        onChangeText={onReference}
        placeholder="Buscar referencia"
        autoCapitalize="characters"
        autoCorrect={false}
      />

      <SwitchField icon="layers" label="Agrupar por tipología" value={grouped} onValueChange={onGrouped} />

      <Button variant="save" icon="search" title="Consultar" loading={loading} onPress={onSearch} style={styles.submit} />
    </View>
  )
}

export default ScheduleFilters
