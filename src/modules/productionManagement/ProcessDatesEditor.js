import { Text, View } from 'react-native'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import { DateField } from '../../components/forms'
import StatusPill from '../../components/StatusPill'
import { formatDay, processStatusLabel, processStatusTone, unworkedMessage } from './productionModel'
import { todayKey } from './orderFormModel'

/**
 * Programación de procesos de una orden (las columnas PROCESOS de la web). Por cada proceso del catálogo: tipología
 * de la ficha, estado y fecha. Igual que la web:
 * - sin lugar de producción, o si el proceso no es de la línea de ese lugar, se muestra "No aplica";
 * - si Gerencia aún no aprueba el proceso en la ficha, se muestra "PENDIENTE" sin fecha;
 * - la fecha no puede ser anterior a hoy; una fecha vencida sin trabajar sale en rojo (reprogramar) y una trabajada
 *   en parte, en naranja (solo aviso). Los errores del backend llegan como production_order_details.{id}.settings.date.
 */
const makeStyles = (t) => ({
  row: { borderRadius: radius.card, borderWidth: 1, borderColor: t.border, padding: 12, marginBottom: 10 },
  rowOff: { backgroundColor: t.surfaceAlt, opacity: 0.75 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  name: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  typology: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  value: { fontFamily: font.inter, fontSize: 13, color: t.gray700, marginTop: 6 },
  note: { fontFamily: font.inter, fontSize: 12, marginTop: 6 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 4 },
})

const ProcessDatesEditor = ({ rows, place, error, readOnly, onChangeDate }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const today = new Date(`${todayKey()}T00:00:00`)

  return rows.map((row) => {
    const { process, warning } = row
    const partial = warning?.status === 'partial'
    const errors = (error?.errors?.[`production_order_details.${process.id}.settings.date`] ?? []).map(String)
    return (
      <View key={process.id} style={[styles.row, !row.enabled && styles.rowOff]}>
        <View style={styles.head}>
          <Text style={styles.name}>{process.name}</Text>
          {!row.enabled ? (
            <StatusPill label="No aplica" tone="gray" dot={false} />
          ) : warning ? (
            <StatusPill label={partial ? 'Trabajada en parte' : 'Fecha sin trabajar'} tone={partial ? 'warning' : 'danger'} />
          ) : (
            <StatusPill label={processStatusLabel(row.status)} tone={processStatusTone(row.status)} />
          )}
        </View>
        <Text style={styles.typology}>Tipología: {row.typology ?? '-'}</Text>

        {!row.enabled ? (
          <Text style={styles.value}>{place ? 'Este proceso no es de la línea del lugar de producción elegido.' : 'Elige primero el lugar de producción.'}</Text>
        ) : row.locked ? (
          <Text style={styles.value}>PENDIENTE · El proceso aún no ha sido aprobado por Gerencia.</Text>
        ) : readOnly ? (
          <Text style={styles.value}>Fecha: {formatDay(row.date)}</Text>
        ) : row.dateLocked ? (
          <Text style={styles.value}>
            Fecha: {formatDay(row.date)} · Esta referencia ya se trabajó en este proceso: su fecha no se puede cambiar.
          </Text>
        ) : (
          <DateField label="Fecha de programación" value={row.date} onChange={(value) => onChangeDate(process.id, value)} minimumDate={today} errors={errors} />
        )}

        {warning ? (
          <Text style={[styles.note, { color: partial ? theme.warningDark : theme.dangerDark }]}>{unworkedMessage(warning)}</Text>
        ) : null}
        {readOnly || !row.enabled || row.locked || row.dateLocked
          ? errors.map((message, index) => (
              <Text key={index} style={styles.error}>
                {message}
              </Text>
            ))
          : null}
      </View>
    )
  })
}

export default ProcessDatesEditor
