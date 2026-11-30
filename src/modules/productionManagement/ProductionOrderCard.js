import { Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import StatusPill from '../../components/StatusPill'
import PriorityPill from './PriorityPill'
import PriorityStars from './PriorityStars'
import {
  colorLabel,
  curveOf,
  fabricLabel,
  formatDay,
  orderStatusTone,
  placeLabel,
  PLACE,
  processesOf,
  processStatusLabel,
  processStatusTone,
  supplierLabel,
  unworkedMessage,
  unworkedOf,
} from './productionModel'
import { processRowsOf } from './orderFormModel'

/**
 * Tarjeta de una orden de producción (un lote): estado, prioridad, tela, color, lugar, curva por destino con el total
 * por talla, y los procesos del catálogo con tipología, estado y fecha (como las columnas PROCESOS de la web: los que
 * no aplican al lugar salen como "No aplica"; si Gerencia no ha aprobado el proceso, "PENDIENTE"). Reemplaza la fila
 * ancha de la web por bloques apilados. `onEdit` muestra "Editar orden"; `onReassign`, "Reasignar curva".
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.bg, borderRadius: radius.card, padding: 12, gap: 8, borderWidth: 1, borderColor: t.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  priorityRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  lot: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  line: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  label: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.5, color: t.gray500, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  destination: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.gray700, width: 92 },
  reference: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.textEmphasis },
  total: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis },
  sizes: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginLeft: 100 },
  empty: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginLeft: 100 },
  totals: { fontFamily: font.inter, fontSize: 12, color: t.gray700 },
  // Procesos como la tablita de Gestión de Colecciones: encabezado gris, filas con borde y columnas centradas
  table: { borderRadius: radius.input, borderWidth: 1, borderColor: t.border, overflow: 'hidden', backgroundColor: t.surface },
  tableHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 10, paddingRight: 4, backgroundColor: t.tertiaryBg },
  th: { fontFamily: font.interSemi, fontSize: 10, letterSpacing: 0.5, color: t.gray500, textTransform: 'uppercase', textAlign: 'center' },
  trow: { paddingVertical: 8, paddingHorizontal: 10, paddingRight: 4, gap: 2 },
  trowBorder: { borderTopWidth: 1, borderTopColor: t.border },
  colProcess: { flex: 1.5, flexBasis: 0, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  colDate: { flex: 1, flexBasis: 0, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  colStatus: { width: 96, alignItems: 'center', justifyContent: 'center' },
  process: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  processName: { fontFamily: font.inter, fontSize: 13, color: t.gray700, textAlign: 'center' },
  processTypology: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, textAlign: 'center' },
  processDate: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, textAlign: 'center' },
  processNote: { fontFamily: font.inter, fontSize: 12, color: t.dangerDark, marginBottom: 2 },
  processNotePartial: { color: t.warningDark },
  off: { fontFamily: font.inter, fontSize: 11, color: t.textMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: t.border,
  },
  editText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.navyText },
})

const ProductionOrderCard = ({ order, sheet, processes = [], sizes = [], levels = [], unworkedDates = [], onEdit, onReassign }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const curve = curveOf(order, sizes)
  const level = levels.find((item) => item.value === Number(order.priority))
  const color = colorLabel(order.color?.[0])
  const fabric = fabricLabel(order.fabric)
  const supplier = order.production_place === PLACE.SATELITE ? supplierLabel(order.supplier) : null
  const sizeTotals = sizes.map((size) => ({ name: size.name, total: curve.reduce((sum, row) => sum + (row.sizes.find((item) => item.id === size.id)?.quantity ?? 0), 0) }))
  const grandTotal = curve.reduce((sum, row) => sum + row.total, 0)
  const reassignments = order.reassignments?.length ?? 0
  // Con el catálogo de procesos se pinta como la web; si no llegó, los procesos guardados en la orden
  const rows = processes.length ? processRowsOf({ order, sheet, processes, place: order.production_place, unworkedDates }) : null
  const offRows = rows ? rows.filter((row) => !row.enabled) : []

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.lot}>Lote {order.cut ?? '—'}</Text>
        <StatusPill label={order.status ?? '—'} tone={orderStatusTone(order.status)} />
      </View>

      {/* Prioridad como en la web: una estrella por nivel (la actual con su número) y, al lado, el nombre del nivel */}
      <View style={styles.priorityRow}>
        <PriorityStars levels={levels} value={Number(order.priority) || 0} size={22} />
        <PriorityPill level={level} />
      </View>

      <Text style={styles.line}>Tela: {fabric ?? 'Sin tela'}</Text>
      <Text style={styles.line}>Color: {color ?? 'Sin color'}</Text>
      <Text style={styles.line}>
        Lugar: {placeLabel(order.production_place)}
        {supplier ? ` · Proveedor: ${supplier}` : ''}
      </Text>
      {reassignments > 0 ? (
        <Text style={styles.line}>
          Recibió curva reasignada de {reassignments} {reassignments === 1 ? 'orden' : 'órdenes'}
        </Text>
      ) : null}

      <Text style={styles.label}>CURVA</Text>
      {curve.map((row) => {
        // Un destino sin referencia ni unidades no se pinta: la web tampoco lo muestra como curva
        if (!row.reference && row.total === 0) return null
        const filled = row.sizes.filter((size) => size.quantity > 0)
        return (
          <View key={row.destination} style={{ gap: 2 }}>
            <View style={styles.row}>
              <Text style={styles.destination}>{row.destination}</Text>
              <Text style={styles.reference} numberOfLines={1}>
                {row.reference?.code ?? 'Sin referencia'}
              </Text>
              <Text style={styles.total}>{row.total} u.</Text>
            </View>
            {filled.length > 0 ? (
              <Text style={styles.sizes}>{filled.map((size) => `${size.name} ${size.quantity}`).join(' · ')}</Text>
            ) : (
              <Text style={styles.empty}>Sin cantidades por talla</Text>
            )}
          </View>
        )
      })}
      {curve.every((row) => !row.reference && row.total === 0) ? (
        <Text style={styles.empty}>Sin curva</Text>
      ) : (
        <Text style={styles.totals}>
          Total por talla: {sizeTotals.map((item) => `${item.name} ${item.total}`).join(' · ')} · Total {grandTotal} u.
        </Text>
      )}

      <Text style={styles.label}>PROCESOS</Text>
      {rows ? (
        <>
          <View style={styles.table}>
            <View style={styles.tableHead}>
              <Text style={[styles.th, styles.colProcess]}>Proceso</Text>
              <Text style={[styles.th, styles.colDate]}>Fecha</Text>
              <Text style={[styles.th, styles.colStatus]}>Estado</Text>
            </View>
            {rows
              .filter((row) => row.enabled)
              .map((row, index) => {
                const partial = row.warning?.status === 'partial'
                return (
                  <View key={row.process.id} style={[styles.trow, index > 0 && styles.trowBorder]}>
                    <View style={styles.process}>
                      <View style={styles.colProcess}>
                        <Text style={styles.processName} numberOfLines={2}>
                          {row.process.name}
                        </Text>
                        {row.typology ? <Text style={styles.processTypology}>{row.typology}</Text> : null}
                      </View>
                      <View style={styles.colDate}>
                        <Text style={[styles.processDate, row.warning && { color: partial ? theme.warningDark : theme.dangerDark }]}>
                          {row.locked ? 'PENDIENTE' : formatDay(row.date)}
                        </Text>
                      </View>
                      <View style={styles.colStatus}>
                        {row.warning ? (
                          <StatusPill label={partial ? 'Trabajada en parte' : 'Fecha sin trabajar'} tone={partial ? 'warning' : 'danger'} />
                        ) : (
                          <StatusPill label={processStatusLabel(row.status)} tone={processStatusTone(row.status)} />
                        )}
                      </View>
                    </View>
                    {row.warning ? <Text style={[styles.processNote, partial && styles.processNotePartial]}>{unworkedMessage(row.warning)}</Text> : null}
                  </View>
                )
              })}
          </View>
          {offRows.length > 0 ? (
            <Text style={styles.off}>
              {order.production_place ? 'No aplica en este lugar' : 'Sin lugar de producción'}: {offRows.map((row) => row.process.name).join(', ')}
            </Text>
          ) : null}
        </>
      ) : processesOf(order).length === 0 ? (
        <Text style={styles.empty}>Sin procesos programados</Text>
      ) : (
        <View style={styles.table}>
          <View style={styles.tableHead}>
            <Text style={[styles.th, styles.colProcess]}>Proceso</Text>
            <Text style={[styles.th, styles.colDate]}>Fecha</Text>
            <Text style={[styles.th, styles.colStatus]}>Estado</Text>
          </View>
          {processesOf(order).map((process, index) => {
            const warning = unworkedOf(unworkedDates, order.id, process)
            const partial = warning?.status === 'partial'
            return (
              <View key={process.id} style={[styles.trow, index > 0 && styles.trowBorder]}>
                <View style={styles.process}>
                  <View style={styles.colProcess}>
                    <Text style={styles.processName} numberOfLines={2}>
                      {process.name}
                    </Text>
                  </View>
                  <View style={styles.colDate}>
                    <Text style={[styles.processDate, warning && { color: partial ? theme.warningDark : theme.dangerDark }]}>{formatDay(process.date)}</Text>
                  </View>
                  <View style={styles.colStatus}>
                    {warning ? (
                      <StatusPill label={partial ? 'Trabajada en parte' : 'Fecha sin trabajar'} tone={partial ? 'warning' : 'danger'} />
                    ) : (
                      <StatusPill label={processStatusLabel(process.status)} tone={processStatusTone(process.status)} />
                    )}
                  </View>
                </View>
                {warning ? <Text style={[styles.processNote, partial && styles.processNotePartial]}>{unworkedMessage(warning)}</Text> : null}
              </View>
            )
          })}
        </View>
      )}

      {onEdit || onReassign ? (
        <View style={styles.actions}>
          {onReassign ? (
            <Pressable style={styles.editButton} onPress={onReassign} accessibilityRole="button" accessibilityLabel={`Reasignar curva del lote ${order.cut ?? ''}`}>
              <Feather name="shuffle" size={14} color={theme.navyText} />
              <Text style={styles.editText}>Reasignar curva</Text>
            </Pressable>
          ) : null}
          {onEdit ? (
            <Pressable style={styles.editButton} onPress={onEdit} accessibilityRole="button" accessibilityLabel={`Editar lote ${order.cut ?? ''}`}>
              <Feather name="edit-2" size={14} color={theme.navyText} />
              <Text style={styles.editText}>Editar orden</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

export default ProductionOrderCard
