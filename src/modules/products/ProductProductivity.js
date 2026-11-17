import { useEffect, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import ProductivityService from '../../services/productivity.service'
import { usePageAction } from '../../context/ChromeContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, NAV_SPACE } from '../../theme/layout'
import { tintByKey } from '../../theme/tints'
import EfficiencyFace from '../../components/EfficiencyFace'
import ErrorState from '../../components/ErrorState'
import EmptyState from '../../components/EmptyState'
import PageCard from '../../components/PageCard'
import Reveal from '../../components/Reveal'
import Spinner from '../../components/Spinner'
import StatusPill from '../../components/StatusPill'
import { efficiencyLevel } from '../dashboards/shiftDashboard'
import { formatMinutes } from '../productivity/format'
import { formatMoment, linesOf } from './productivityLines'

/**
 * Productividad de una referencia (views/pages/products/Productivity.js de la web, botón "Ver productividad" del
 * listado de productos): la línea de producción de cada lote de la ficha técnica, con sus procesos en orden y, dentro
 * de cada uno, los puestos por los que pasó (tiempos, personas, registros y eficiencia). Permiso products.find.
 *
 * @param {string|number} sheetId - Id de la ficha técnica del producto
 * @param {string|number} [orderId] - Orden de producción: solo sus trabajos (la vista "productividad de la orden")
 * @param {string} [title] - Referencia del producto (para el encabezado)
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 12 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  meta: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  lotMeta: { marginBottom: 4 },
  process: { gap: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: t.border, marginTop: 10 },
  processHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  number: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: tintByKey(t, 'navy').bg },
  numberText: { fontFamily: font.montserratBold, fontSize: 13, color: tintByKey(t, 'navy').fg },
  processName: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  steps: { gap: 4 },
  step: { gap: 6, backgroundColor: t.surfaceAlt, borderRadius: radius.input, padding: 12 },
  stepHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  stepName: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  lineItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lineText: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  arrow: { alignItems: 'center', paddingVertical: 2 },
  efficiency: { flexDirection: 'row', alignItems: 'center', gap: 6 },
})

const TONE = { super: 'info', high: 'success', medium: 'warning', low: 'danger', zero: 'gray' }

// Eficiencia de un grupo: "En curso" mientras algún registro no termina, "Sin eficiencia" si no se pudo calcular
const Efficiency = ({ value, running }) => {
  const styles = useStyles(makeStyles)
  if (value === null || value === undefined) {
    return <StatusPill label={running ? 'En curso' : 'Sin eficiencia'} tone={running ? 'info' : 'gray'} dot={running} />
  }
  const level = efficiencyLevel(value)
  return (
    <View style={styles.efficiency}>
      <EfficiencyFace level={level} size={22} animated={false} />
      <StatusPill label={`${String(value).replace('.', ',')} %`} tone={TONE[level]} dot={false} />
    </View>
  )
}

const rangeOf = (summary) => `${formatMoment(summary.start)} → ${summary.end ? formatMoment(summary.end) : 'en curso'}`

const ProductProductivity = ({ sheetId, orderId = null, title }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [details, setDetails] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  usePageAction(`Productividad${title ? ` · ${title}` : ' de la referencia'}`)

  // La ficha no cambia mientras la pantalla está abierta: el estado inicial ya es "cargando"
  useEffect(() => {
    let active = true
    ProductivityService.technicalSheetProductivity(sheetId)
      .then((response) => {
        if (!active) return
        const all = response?.data?.productivity_details ?? []
        // Desde una orden (botón "Ver productividad" de la lista de órdenes de la web): solo los trabajos de ese lote
        setDetails(orderId ? all.filter((detail) => String(detail.production_order_id) === String(orderId)) : all)
      })
      .catch((failure) => {
        if (!active) return
        setDetails([])
        setError(failure?.error?.message ?? failure?.message ?? 'No se pudo consultar la productividad de la referencia.')
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [sheetId, orderId])

  const lines = linesOf(details)

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {loading ? (
        <View style={styles.center}>
          <Spinner screen>
            <Text style={styles.centerText}>CARGANDO DATOS...</Text>
          </Spinner>
        </View>
      ) : error ? (
        <ErrorState error={error} />
      ) : lines.length === 0 ? (
        <EmptyState
          icon="activity"
          title="Sin trabajos registrados"
          text={orderId ? 'Esta orden de producción aún no tiene trabajos registrados.' : 'Esta referencia aún no tiene trabajos registrados.'}
        />
      ) : (
        lines.map((lot, lotIndex) => (
          <Reveal key={lot.key} index={lotIndex}>
            <PageCard title={lot.label} aside={<Efficiency value={lot.summary.efficiency} running={!lot.summary.end} />}>
              <Text style={[styles.meta, styles.lotMeta]}>
                {lot.processes.length} {lot.processes.length === 1 ? 'proceso' : 'procesos'} · {formatMinutes(lot.summary.minutes)} trabajados
              </Text>
              {lot.processes.map((process, index) => (
                <View key={process.key} style={styles.process}>
                  <View style={styles.processHead}>
                    <View style={styles.number}>
                      <Text style={styles.numberText}>{index + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.processName}>{process.name}</Text>
                      <Text style={styles.meta}>
                        {rangeOf(process.summary)} · {formatMinutes(process.summary.minutes)}
                      </Text>
                    </View>
                    <Efficiency value={process.summary.efficiency} running={!process.summary.end} />
                  </View>
                  <View style={styles.steps}>
                    {process.steps.map((step, position) => (
                      <View key={step.key}>
                        {position > 0 ? (
                          <View style={styles.arrow}>
                            <Feather name="chevron-down" size={18} color={theme.gray400} />
                          </View>
                        ) : null}
                        <View style={styles.step}>
                          <View style={styles.stepHead}>
                            <Text style={styles.stepName} numberOfLines={2}>
                              {step.name}
                            </Text>
                            <Efficiency value={step.summary.efficiency} running={!step.summary.end} />
                          </View>
                          <Text style={styles.meta}>{rangeOf(step.summary)}</Text>
                          <View style={styles.line}>
                            <View style={styles.lineItem}>
                              <Feather name="clock" size={13} color={theme.gray500} />
                              <Text style={styles.lineText}>{formatMinutes(step.summary.minutes)}</Text>
                            </View>
                            <View style={styles.lineItem}>
                              <Feather name="users" size={13} color={theme.gray500} />
                              <Text style={styles.lineText}>{step.summary.people}</Text>
                            </View>
                            {step.records > 1 ? (
                              <View style={styles.lineItem}>
                                <Feather name="layers" size={13} color={theme.gray500} />
                                <Text style={styles.lineText}>{step.records} registros</Text>
                              </View>
                            ) : null}
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </PageCard>
          </Reveal>
        ))
      )}
    </ScrollView>
  )
}

export default ProductProductivity
