import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, navInsetOf } from '../../theme/layout'
import PressableScale from '../../components/PressableScale'
import { tintByKey } from '../../theme/tints'
import EfficiencyFace from '../../components/EfficiencyFace'
import { EFFICIENCY_LOOK, efficiencyLevel, efficiencyMessages } from '../dashboards/shiftDashboard'
import CardHead from './CardHead'
import RollsCard from './RollsCard'
import { initialUsed, rollsPayload } from './rollsModel'
import {
  allSizes,
  cellQuantity,
  finishPayload,
  formatDateTime,
  formatMinutes,
  formatNumber,
  initialQuantities,
  pendingUnits,
} from './workstationModel'

// Frase de ánimo según la eficiencia (cheerOf de la web)
const cheerOf = (efficiency) => {
  if (efficiency === null || efficiency === undefined) return null
  const value = Number(efficiency)
  if (value > 100) return '¡Increíble! Superaron la meta'
  if (value >= 100) return '¡Lo hicieron muy bien!'
  if (value >= 90) return '¡Buen trabajo, equipo!'
  if (value >= 70) return '¡Bien! Vamos por más'
  return '¡Ánimo! La próxima sale mejor'
}

const makeStyles = (t) => ({
  effCard: { borderRadius: radius.card, padding: 16, alignItems: 'center', gap: 8 },
  effValue: { fontFamily: font.montserratXBold, fontSize: 36 },
  effLabel: { fontFamily: font.poppinsSemi, fontSize: 12, letterSpacing: 1, color: t.gray600 },
  effMessage: { fontFamily: font.montserratBold, fontSize: 15, textAlign: 'center' },
  cheer: { fontFamily: font.interSemi, fontSize: 13, color: t.blueAccent, textAlign: 'center' },
  root: { flex: 1, backgroundColor: t.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: t.surface,
    borderBottomWidth: 1,
    borderBottomColor: t.border,
  },
  title: { fontFamily: font.montserratBold, fontSize: 18, color: t.text },
  close: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  scroll: { padding: 20, gap: 16, paddingBottom: 140 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 12, ...cardShadow },
  section: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.2, color: t.blueAccent },
  label: { fontFamily: font.interSemi, fontSize: 11, letterSpacing: 0.8, color: t.gray500 },
  strong: { fontFamily: font.montserratBold, fontSize: 16, color: t.text },
  small: { fontFamily: font.inter, fontSize: 12, color: t.gray500, lineHeight: 17 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { flexGrow: 1, flexBasis: '45%', backgroundColor: t.gray50, borderRadius: 12, padding: 12, gap: 4 },
  stopRow: { borderTopWidth: 1, borderTopColor: t.border, paddingVertical: 8, gap: 2 },
  stopName: { fontFamily: font.interSemi, fontSize: 14, color: t.text },
  destination: { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 12, gap: 10 },
  destinationName: { fontFamily: font.montserratBold, fontSize: 15, color: t.text },
  cell: { width: '30%', flexGrow: 1, gap: 4 },
  cellLabel: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.gray600, textAlign: 'center' },
  input: {
    minHeight: 50,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: t.border,
    backgroundColor: t.surface,
    fontFamily: font.montserratBold,
    fontSize: 18,
    color: t.text,
    textAlign: 'center',
    paddingVertical: 8,
  },
  rowTotal: { fontFamily: font.montserratBold, fontSize: 15, color: t.text, alignSelf: 'flex-end' },
  totalsValue: { fontFamily: font.montserratXBold, fontSize: 28, color: t.blueAccent },
  sizeTotal: { flexGrow: 1, flexBasis: '30%', backgroundColor: t.gray50, borderRadius: 12, padding: 10, alignItems: 'center', gap: 2 },
  sizeTotalName: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.gray600 },
  sizeTotalValue: { fontFamily: font.montserratBold, fontSize: 16, color: t.text },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: t.dangerSoft, borderRadius: 12, padding: 12 },
  noticeText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.dangerDark, lineHeight: 19 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 12,
    backgroundColor: t.surface,
    borderTopWidth: 1,
    borderTopColor: t.border,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  footerBtn: { flex: 1, minHeight: 52, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  cancelBtn: { backgroundColor: t.tertiaryBg },
  cancelText: { fontFamily: font.poppinsSemi, fontSize: 15, color: t.text },
  confirmBtn: { backgroundColor: t.navy },
  confirmText: { fontFamily: font.poppinsSemi, fontSize: 15, color: t.onBrand },
  disabled: { opacity: 0.5 },
  question: { borderWidth: 1.5, borderColor: t.border },
  questionError: { borderColor: t.danger },
  questionText: { fontFamily: font.inter, fontSize: 12, color: t.danger, lineHeight: 17 },
  answers: { flexDirection: 'row', gap: 10 },
  answer: { flex: 1, minHeight: 48, borderRadius: radius.button, borderWidth: 1.5, borderColor: t.borderStrong, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  answerOn: { backgroundColor: t.navy, borderColor: t.navy },
  answerText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.text, textAlign: 'center' },
  answerTextOn: { color: t.onBrand },
  typedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  typedInput: {
    flex: 1,
    minHeight: 64,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderColor: t.border,
    backgroundColor: t.surfaceAlt,
    fontFamily: font.montserratXBold,
    fontSize: 28,
    color: t.textEmphasis,
    textAlign: 'center',
    paddingVertical: 8,
  },
  typedFocused: { borderColor: t.focus, backgroundColor: t.surface },
  step: { width: 52, height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: t.borderStrong, backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center' },
  capTrack: { height: 6, borderRadius: 3, backgroundColor: t.gray200, overflow: 'hidden' },
  capFill: { height: 6, borderRadius: 3, backgroundColor: t.blue },
  capNote: { fontFamily: font.inter, fontSize: 12, color: t.warningDark, lineHeight: 17 },
})

/**
 * Finalizar el trabajo en curso. Muestra el resumen (referencia y lote, total, personas, inicio y fin al momento,
 * paradas) y la tabla de unidades por destino y talla, precargada con la curva de la orden para corregir lo que no
 * salió igual. El resumen viene del servidor al abrir el modal (`work.preview`); al confirmar se recalcula con la
 * hora real. Se monta al abrirlo, así arranca siempre con la curva actual.
 *
 * @param {Object} props
 * @param {Function} props.onClose - Cierra el modal
 * @param {Object} props.work - Trabajo en curso (con `destinations` y `preview`)
 * @param {boolean} props.busy - Mientras se finaliza
 * @param {string|null} props.error - Mensaje de error de la API
 * @param {Object} props.errors - Errores de la API por campo (`lot_complete`, `rolls.0.used`…): se muestran en su sitio
 * @param {Function} props.onConfirm - Recibe (quantities | null, units | null, rolls | null, lotComplete | null): las unidades por destino y talla
 *   [{ production_order_detail_id, size_id, quantity }] solo si el puesto crea ingresos; el total hecho solo si el
 *   puesto digita el total al finalizar (total_at_finish, tope finish_cap); los metros utilizados de
 *   cada rollo, si el puesto registra la curva y la orden tiene rollos; y si el lote quedó completo, cuando se registran
 *   menos unidades de las que le faltan (null si no se ha respondido: el servidor lo pide)
 */
const FinishModal = ({ onClose, work, busy, error, errors = {}, onConfirm }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const [typedFocus, setTypedFocus] = useState(false)
  const [quantities, setQuantities] = useState(() => initialQuantities(work?.destinations))

  // Qué pide este puesto al finalizar (igual que ModalFinishProductivityDetail de la web)
  const createsIngress = !!work?.creates_ingress
  const totalAtFinish = !!work?.total_at_finish
  const cap = Number(work?.finish_cap ?? 0)
  const [typed, setTyped] = useState(() => (work?.finish_cap === null || work?.finish_cap === undefined ? '' : String(work.finish_cap)))
  const typedUnits = Math.min(Number(typed) || 0, cap)
  // Botones − / + junto al campo: sin pasar de 0 ni del tope
  const stepTyped = (delta) => setTyped(String(Math.min(Math.max((Number(typed) || 0) + delta, 0), cap)))

  // Tela utilizada de cada rollo (solo el puesto que registra la curva) y lo que sobra que se pasa a otras referencias
  const rolls = createsIngress ? (work?.rolls ?? []) : []
  const [usedRolls, setUsedRolls] = useState(() => initialUsed(work?.rolls))
  const [redistributed, setRedistributed] = useState({})
  // Rollos que ya se escribieron a mano: la respuesta de «¿El lote quedó completo?» no los cambia
  const [touchedRolls, setTouchedRolls] = useState({})
  const [lotComplete, setLotComplete] = useState(null)
  const answerComplete = (value) => {
    setLotComplete(value)
    // Completo: los rollos se dan por gastados con lo asignado. Incompleto: se digita lo que se gastó
    setUsedRolls((current) => ({
      ...current,
      ...Object.fromEntries(rolls.filter((roll) => !touchedRolls[roll.id]).map((roll) => [roll.id, value ? initialUsed([roll])[roll.id] : '0'])),
    }))
  }

  // Al fallar por un campo, la pantalla se desplaza hasta la pregunta o la tela para que el error quede a la vista
  const scrollRef = useRef(null)
  const offsets = useRef({})
  useEffect(() => {
    const target = errors.lot_complete ? 'question' : Object.keys(errors).some((key) => key.startsWith('rolls')) ? 'rolls' : null
    if (target && offsets.current[target] !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, offsets.current[target] - 12), animated: true })
    else if (error) scrollRef.current?.scrollToEnd({ animated: true })
  }, [error, errors])

  const destinations = work?.destinations ?? []
  const sizes = allSizes(destinations)
  const preview = work?.preview
  const stops = preview?.stops ?? []

  const quantity = (detailId, sizeId) => cellQuantity(quantities, detailId, sizeId)
  const rowTotal = (detailId) => sizes.reduce((sum, size) => sum + quantity(detailId, size.id), 0)
  const sizeTotal = (sizeId) =>
    destinations.reduce((sum, destination) => sum + quantity(destination.production_order_detail_id, sizeId), 0)
  const total = destinations.reduce((sum, destination) => sum + rowTotal(destination.production_order_detail_id), 0)
  // Unidades que se mostrarán en el resumen según cómo cuenta el puesto
  const shownUnits = createsIngress ? total : totalAtFinish ? typedUnits : (work?.produced ?? preview?.units ?? null)
  const canConfirm = !busy && (!totalAtFinish || typed !== '')

  // Eficiencia en vivo (igual que la web): con unidades digitadas se recalcula con el tiempo por unidad de la regla
  const byUnits = !createsIngress && work?.measurement === 'units'
  const afterShift = !!work?.shift_end && preview?.end === work.shift_end
  const countsAtFinish = !!work?.counts_at_finish
  // Con menos unidades de las que le faltan al lote hay que decir si quedó completo; con el lote incompleto la tela que
  // sobra sigue reservada para él
  const pending = pendingUnits(destinations)
  const asksComplete = countsAtFinish && total < pending
  const complete = !asksComplete || lotComplete === true
  const baseCapacity = work?.rule?.capacities?.[0]
  const factor = Number(work?.multiplier?.factor) || 1
  const unitMinutes = baseCapacity
    ? (baseCapacity.time_unit === 'seg' ? baseCapacity.time / 60 : Number(baseCapacity.time)) * factor
    : null
  const liveUnits = countsAtFinish ? total : totalAtFinish ? typedUnits : null
  const standardMinutes = liveUnits !== null && unitMinutes !== null ? unitMinutes * liveUnits : preview?.standard_minutes
  const liveEfficiency =
    liveUnits !== null
      ? Number(preview?.worked_minutes) > 0 && unitMinutes !== null
        ? Math.round((standardMinutes / Number(preview.worked_minutes)) * 10000) / 100
        : null
      : preview?.efficiency
  const level = efficiencyLevel(liveEfficiency)
  const look = tintByKey(theme, EFFICIENCY_LOOK[level].tint)
  const efficiencyText = liveEfficiency === null || liveEfficiency === undefined ? '0' : formatNumber(liveEfficiency)
  const estimated = standardMinutes && preview?.people ? Number(standardMinutes) / Number(preview.people) : null
  const cheer = cheerOf(liveEfficiency)
  const unitsStat = createsIngress ? total : totalAtFinish ? typedUnits : byUnits ? work?.produced : preview?.units

  // "BO001-A": referencia y lote, sin espacios
  const reference = [work?.reference?.code, work?.production_order?.lot].filter(Boolean).join('-')

  // Solo dígitos; al salir de una celda vacía queda 0 (como la web)
  const change = (detailId, sizeId, value) => {
    if (!/^\d*$/.test(value)) return
    setQuantities((current) => ({ ...current, [detailId]: { ...current[detailId], [sizeId]: value } }))
  }
  const leave = (detailId, sizeId) => {
    if (quantities[detailId]?.[sizeId] === '') change(detailId, sizeId, '0')
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <Text style={styles.title}>Finalizar trabajo</Text>
          <Pressable style={styles.close} onPress={onClose} disabled={busy} accessibilityRole="button" accessibilityLabel="Cerrar">
            <Feather name="x" size={20} color={theme.text} />
          </Pressable>
        </View>

        <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {/* Resultado: carita, eficiencia y mensaje; tiempo trabajado y totales */}
          <View style={[styles.effCard, { backgroundColor: look.bg }]}>
            <EfficiencyFace key={level} level={level} size={84} />
            <Text style={[styles.effValue, { color: look.fg }]}>{efficiencyText} %</Text>
            <Text style={styles.effLabel}>EFICIENCIA</Text>
            <Text style={[styles.effMessage, { color: look.fg }]}>{efficiencyMessages[level]}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.label}>TIEMPO DE TRABAJO{reference ? ` · ${reference}` : ''}</Text>
            <Text style={styles.strong}>Trabajaron {formatMinutes(Math.max(0, Number(preview?.duration_minutes ?? 0) - Number(preview?.stop_minutes ?? 0)))}</Text>
            <Text style={styles.small}>
              De {formatDateTime(preview?.start)} a {formatDateTime(preview?.end)}
              {estimated !== null ? ` · Estimado: ${formatMinutes(estimated)}` : ''}
            </Text>
            {cheer ? <Text style={styles.cheer}>{cheer}</Text> : null}
            <View style={styles.grid}>
              {createsIngress || byUnits || (unitsStat !== null && unitsStat !== undefined) ? (
                <View style={styles.stat}>
                  <Text style={styles.strong}>{formatNumber(unitsStat)}</Text>
                  <Text style={styles.label}>UNIDADES</Text>
                </View>
              ) : null}
              <View style={styles.stat}>
                <Text style={styles.strong}>{formatMinutes(preview?.stop_minutes)}</Text>
                <Text style={styles.label}>EN PARADAS</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.strong}>{formatNumber(preview?.people)}</Text>
                <Text style={styles.label}>{Number(preview?.people) === 1 ? 'PERSONA' : 'PERSONAS'}</Text>
              </View>
            </View>
          </View>

          {/* Resumen del trabajo */}
          <View style={styles.card}>
            <Text style={styles.section}>RESUMEN DEL TRABAJO</Text>
            <View style={styles.grid}>
              <View style={styles.stat}>
                <Text style={styles.label}>REFERENCIA</Text>
                <Text style={styles.strong}>{reference || '—'}</Text>
              </View>
              {shownUnits !== null ? (
                <View style={styles.stat}>
                  <Text style={styles.label}>TOTAL</Text>
                  <Text style={styles.strong}>{formatNumber(shownUnits)} uds</Text>
                </View>
              ) : null}
              <View style={styles.stat}>
                <Text style={styles.label}>PERSONAS</Text>
                <Text style={styles.strong}>{preview?.people ?? work?.rule?.people ?? '—'}</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.label}>INICIO</Text>
                <Text style={styles.strong}>{formatDateTime(preview?.start ?? work?.start)}</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.label}>FIN</Text>
                <Text style={styles.strong}>{formatDateTime(preview?.end)}</Text>
                <Text style={styles.small}>{afterShift ? 'Fin del turno' : 'Al finalizar ahora'}</Text>
              </View>
            </View>
          </View>

          {/* Paradas del trabajo */}
          <View style={styles.card}>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text style={styles.section}>PARADAS</Text>
              <Text style={styles.small}>Tiempo en paradas: {formatMinutes(preview?.stop_minutes)}</Text>
            </View>
            {stops.length ? (
              stops.map((stop, index) => (
                <View key={`${stop.type}-${stop.stop_id}-${index}`} style={styles.stopRow}>
                  <Text style={styles.stopName}>{stop.name}</Text>
                  <Text style={styles.small}>
                    {stop.type === 'programmed' ? 'Programada' : 'No programada'} · {formatDateTime(stop.start)} a{' '}
                    {formatDateTime(stop.end)} · {formatMinutes(stop.minutes)}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.small}>No hubo paradas durante este trabajo.</Text>
            )}
          </View>

          {/* Puestos sin +1: digitan cuántas unidades hicieron (hasta lo que le falta al lote en el paso) */}
          {totalAtFinish ? (
            <View style={styles.card}>
              <CardHead
                icon="edit-3"
                tint="green"
                title="Unidades hechas"
                subtitle={`Máximo ${formatNumber(cap)}: es lo que le falta al lote en este puesto.`}
              />
              <View style={styles.typedRow}>
                <PressableScale
                  scaleTo={0.9}
                  style={[styles.step, (busy || !Number(typed)) && styles.disabled]}
                  disabled={busy || !Number(typed)}
                  onPress={() => stepTyped(-1)}
                  accessibilityRole="button"
                  accessibilityLabel="Restar una unidad"
                >
                  <Feather name="minus" size={20} color={theme.text} />
                </PressableScale>
                <TextInput
                  style={[styles.typedInput, typedFocus && styles.typedFocused]}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={typed}
                  onChangeText={(value) => {
                    if (/^\d*$/.test(value)) setTyped(value)
                  }}
                  onFocus={() => setTypedFocus(true)}
                  onBlur={() => setTypedFocus(false)}
                  placeholder="0"
                  placeholderTextColor={theme.gray400}
                  selectTextOnFocus
                  accessibilityLabel="Unidades hechas"
                />
                <PressableScale
                  scaleTo={0.9}
                  style={[styles.step, (busy || typedUnits >= cap) && styles.disabled]}
                  disabled={busy || typedUnits >= cap}
                  onPress={() => stepTyped(1)}
                  accessibilityRole="button"
                  accessibilityLabel="Sumar una unidad"
                >
                  <Feather name="plus" size={20} color={theme.text} />
                </PressableScale>
              </View>
              <View style={styles.capTrack}>
                <View style={[styles.capFill, { width: `${cap ? Math.min((typedUnits / cap) * 100, 100) : 0}%` }]} />
              </View>
              {Number(typed) > cap ? (
                <Text style={styles.capNote}>Pasa del máximo: se guardarán {formatNumber(cap)} unidades.</Text>
              ) : null}
            </View>
          ) : null}

          {/* Unidades por destino y talla: corrige lo que no salió igual a la curva */}
          {createsIngress ? (
          <View style={styles.card}>
            <Text style={styles.section}>UNIDADES POR DESTINO Y TALLA</Text>
            <Text style={styles.small}>Viene la curva de la orden: corrige solo lo que no salió igual.</Text>
            {destinations.map((destination) => {
              const detailId = destination.production_order_detail_id
              const own = new Set(destination.sizes.map((size) => size.size_id))
              const ownSizes = sizes.filter((size) => own.has(size.id))
              return (
                <View key={detailId} style={styles.destination}>
                  <View style={[styles.row, { justifyContent: 'space-between' }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.destinationName}>{destination.destination || '-'}</Text>
                      <Text style={styles.small}>{destination.reference || '-'}</Text>
                    </View>
                    <Text style={styles.rowTotal}>{formatNumber(rowTotal(detailId))}</Text>
                  </View>
                  <View style={styles.grid}>
                    {ownSizes.map((size) => (
                      <View key={size.id} style={styles.cell}>
                        <Text style={styles.cellLabel}>{size.name}</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="number-pad"
                          maxLength={6}
                          value={quantities[detailId]?.[size.id] ?? ''}
                          onChangeText={(value) => change(detailId, size.id, value)}
                          onBlur={() => leave(detailId, size.id)}
                          selectTextOnFocus
                          accessibilityLabel={`${destination.destination} talla ${size.name}`}
                        />
                      </View>
                    ))}
                  </View>
                </View>
              )
            })}
          </View>
          ) : null}

          {/* Totales por talla */}
          {createsIngress ? (
          <View style={styles.card}>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text style={styles.section}>TOTALES</Text>
              <Text style={styles.totalsValue}>{formatNumber(total)}</Text>
            </View>
            <View style={styles.grid}>
              {sizes.map((size) => (
                <View key={size.id} style={styles.sizeTotal}>
                  <Text style={styles.sizeTotalName}>{size.name}</Text>
                  <Text style={styles.sizeTotalValue}>{formatNumber(sizeTotal(size.id))}</Text>
                </View>
              ))}
            </View>
          </View>
          ) : null}

          {/* Pregunta de lote completo: solo si se registran menos unidades de las que le faltan */}
          {asksComplete ? (
            <View
              style={[styles.card, styles.question, errors.lot_complete && styles.questionError]}
              onLayout={(event) => {
                offsets.current.question = event.nativeEvent.layout.y
              }}
            >
              <Text style={styles.strong}>¿El lote quedó completo?</Text>
              <Text style={styles.small}>
                Se registran {formatNumber(total)} de las {formatNumber(pending)} unidades que le faltan al lote.
              </Text>
              <View style={styles.answers}>
                {[
                  { value: true, label: 'Sí, quedó completo' },
                  { value: false, label: 'No, faltan unidades' },
                ].map((option) => {
                  const active = lotComplete === option.value
                  return (
                    <Pressable
                      key={option.label}
                      style={[styles.answer, active && styles.answerOn]}
                      onPress={() => answerComplete(option.value)}
                      disabled={busy}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: active }}
                    >
                      <Text style={[styles.answerText, active && styles.answerTextOn]}>{option.label}</Text>
                    </Pressable>
                  )
                })}
              </View>
              {errors.lot_complete ? <Text style={styles.questionText}>{[errors.lot_complete].flat().join(' ')}</Text> : null}
            </View>
          ) : null}

          {rolls.length ? (
            <View
              onLayout={(event) => {
                offsets.current.rolls = event.nativeEvent.layout.y
              }}
            >
              <RollsCard
                rolls={rolls}
                targets={work?.roll_targets}
                used={usedRolls}
                onUsed={(id, value) => {
                  setTouchedRolls((current) => ({ ...current, [id]: true }))
                  setUsedRolls((current) => ({ ...current, [id]: value }))
                }}
                redistributed={redistributed}
                onRedistributed={(id, entries) => setRedistributed((current) => ({ ...current, [id]: entries }))}
                complete={complete}
                errors={errors}
                busy={busy}
              />
            </View>
          ) : null}

          {error ? (
            <View style={styles.notice}>
              <Feather name="alert-triangle" size={16} color={theme.dangerDark} style={{ marginTop: 2 }} />
              <Text style={styles.noticeText}>{error}</Text>
            </View>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: navInsetOf(insets) + 12 }]}>
          <Pressable style={[styles.footerBtn, styles.cancelBtn]} onPress={onClose} disabled={busy} accessibilityRole="button">
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
          <Pressable
            style={[styles.footerBtn, styles.confirmBtn, !canConfirm && styles.disabled]}
            onPress={() =>
              onConfirm(
                createsIngress ? finishPayload(destinations, quantities) : null,
                totalAtFinish ? typedUnits : null,
                rolls.length ? rollsPayload(rolls, usedRolls, redistributed, complete) : null,
                asksComplete ? lotComplete : null,
              )
            }
            disabled={!canConfirm}
            accessibilityRole="button"
          >
            {busy ? <ActivityIndicator color={theme.onBrand} /> : <Feather name="check-circle" size={18} color={theme.onBrand} />}
            <Text style={styles.confirmText}>Finalizar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

export default FinishModal
