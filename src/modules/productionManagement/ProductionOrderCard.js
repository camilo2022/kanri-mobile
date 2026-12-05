import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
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
import ActionSheet from '../../components/ActionSheet'
import MoreDots from '../../components/MoreDots'

/**
 * Tarjeta de una orden de producción (un lote): estado, prioridad, tela, color, lugar, curva por destino con el total
 * por talla, y los procesos del catálogo con tipología, estado y fecha (como las columnas PROCESOS de la web: los que
 * no aplican al lugar salen como "No aplica"; si Gerencia no ha aprobado el proceso, "PENDIENTE"). Reemplaza la fila
 * ancha de la web por bloques apilados. tocarla abre un menú: `onEdit` es "Editar orden de producción"; `onReassign`, "Reasignar curva".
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
  // Curva como en la web: DESTINO · REFERENCIA · una columna por talla · TOTAL
  curveTable: { borderRadius: radius.input, borderWidth: 1, borderColor: t.border, overflow: 'hidden', backgroundColor: t.surface, alignSelf: 'flex-start' },
  curveRow: { flexDirection: 'row', alignItems: 'stretch' },
  curveHead: { backgroundColor: t.tertiaryBg },
  curveFoot: { backgroundColor: t.tertiaryBg, borderTopWidth: 1, borderTopColor: t.border },
  curveCell: { paddingVertical: 7, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1, borderRightColor: t.border },
  curveCellLast: { borderRightWidth: 0 },
  curveBorder: { borderTopWidth: 1, borderTopColor: t.border },
  curveHeadText: { fontFamily: font.interSemi, fontSize: 10, letterSpacing: 0.5, color: t.gray500, textTransform: 'uppercase', textAlign: 'center' },
  curveText: { fontFamily: font.inter, fontSize: 12, color: t.textEmphasis, textAlign: 'center' },
  scrollHint: { fontFamily: font.inter, fontSize: 11, color: t.textMuted },
  curveTotal: { fontFamily: font.montserratBold, fontSize: 12, color: t.textEmphasis, textAlign: 'center' },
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
})

const ProductionOrderCard = ({ order, sheet, processes = [], sizes = [], levels = [], unworkedDates = [], onEdit, onReassign }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [menu, setMenu] = useState(false)
  const actions = [
    ...(onReassign ? [{ icon: 'shuffle', label: 'Reasignar curva', onPress: onReassign }] : []),
    ...(onEdit ? [{ icon: 'edit-2', label: 'Editar orden de producción', onPress: onEdit }] : []),
  ]
  const curve = curveOf(order, sizes)
  const level = levels.find((item) => item.value === Number(order.priority))
  const color = colorLabel(order.color?.[0])
  const fabric = fabricLabel(order.fabric)
  const supplier = order.production_place === PLACE.SATELITE ? supplierLabel(order.supplier) : null
  const sizeTotals = sizes.map((size) => ({ name: size.name, total: curve.reduce((sum, row) => sum + (row.sizes.find((item) => item.id === size.id)?.quantity ?? 0), 0) }))
  const grandTotal = curve.reduce((sum, row) => sum + row.total, 0)
  // Las tallas sin unidades en esta orden no se muestran (igual que en Movimientos)
  const shownSizes = sizes.filter((size, index) => sizeTotals[index].total > 0)
  const shownTotals = sizeTotals.filter((item) => item.total > 0)
  const reassignments = order.reassignments?.length ?? 0
  // Con el catálogo de procesos se pinta como la web; si no llegó, los procesos guardados en la orden
  const rows = processes.length ? processRowsOf({ order, sheet, processes, place: order.production_place, unworkedDates }) : null
  const offRows = rows ? rows.filter((row) => !row.enabled) : []

  return (
    <View style={styles.card}>
      {/* Solo el encabezado abre las opciones: si fuera toda la tarjeta, deslizar la tabla de la curva abriría el menú */}
      <Pressable style={styles.head} disabled={actions.length === 0} onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={`Opciones del lote ${order.cut ?? ''}`}>
        <Text style={styles.lot}>Lote {order.cut ?? '—'}</Text>
        <StatusPill label={order.status ?? '—'} tone={orderStatusTone(order.status)} />
        {actions.length > 0 ? <View style={{ marginLeft: 'auto' }}><MoreDots /></View> : null}
      </Pressable>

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
      {curve.every((row) => !row.reference && row.total === 0) ? (
        <Text style={styles.empty}>Sin curva</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.curveTable}>
            <View style={[styles.curveRow, styles.curveHead]}>
              <View style={[styles.curveCell, { width: 84 }]}>
                <Text style={styles.curveHeadText}>Destino</Text>
              </View>
              <View style={[styles.curveCell, { width: 96 }]}>
                <Text style={styles.curveHeadText}>Referencia</Text>
              </View>
              {shownSizes.map((size) => (
                <View key={size.id} style={[styles.curveCell, { width: 40 }]}>
                  <Text style={styles.curveHeadText}>{size.name}</Text>
                </View>
              ))}
              <View style={[styles.curveCell, styles.curveCellLast, { width: 50 }]}>
                <Text style={styles.curveHeadText}>Total</Text>
              </View>
            </View>
            {curve
              // Un destino sin referencia ni unidades no se pinta: la web tampoco lo muestra como curva
              .filter((row) => row.reference || row.total > 0)
              .map((row) => (
                <View key={row.destination} style={[styles.curveRow, styles.curveBorder]}>
                  <View style={[styles.curveCell, { width: 84 }]}>
                    <Text style={styles.curveText}>{row.destination}</Text>
                  </View>
                  <View style={[styles.curveCell, { width: 96 }]}>
                    <Text style={styles.curveText} numberOfLines={1}>
                      {row.reference?.code ?? '-'}
                    </Text>
                  </View>
                  {shownSizes.map((size) => {
                    const quantity = row.sizes.find((item) => item.id === size.id)?.quantity ?? 0
                    return (
                      <View key={size.id} style={[styles.curveCell, { width: 40 }]}>
                        <Text style={[styles.curveText, quantity === 0 && { opacity: 0.35 }]}>{quantity === 0 ? '-' : quantity}</Text>
                      </View>
                    )
                  })}
                  <View style={[styles.curveCell, styles.curveCellLast, { width: 50 }]}>
                    <Text style={styles.curveTotal}>{row.total}</Text>
                  </View>
                </View>
              ))}
            <View style={[styles.curveRow, styles.curveFoot]}>
              <View style={[styles.curveCell, { width: 84 + 96 }]}>
                <Text style={styles.curveTotal}>TOTAL</Text>
              </View>
              {shownTotals.map((item, index) => (
                <View key={shownSizes[index].id} style={[styles.curveCell, { width: 40 }]}>
                  <Text style={styles.curveTotal}>{item.total}</Text>
                </View>
              ))}
              <View style={[styles.curveCell, styles.curveCellLast, { width: 50 }]}>
                <Text style={styles.curveTotal}>{grandTotal}</Text>
              </View>
            </View>
          </View>
        </ScrollView>
      )}
      {shownSizes.length > 4 && !curve.every((row) => !row.reference && row.total === 0) ? <Text style={styles.scrollHint}>Desliza la tabla hacia los lados para ver todas las tallas</Text> : null}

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

      <ActionSheet visible={menu} onClose={() => setMenu(false)} title={`Lote ${order.cut ?? '—'}`} subtitle="Opciones de la orden" actions={actions} />
    </View>
  )
}

export default ProductionOrderCard
