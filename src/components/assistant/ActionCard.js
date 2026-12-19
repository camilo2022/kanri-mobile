import { useEffect, useState } from 'react'
import { ActivityIndicator, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import PressableScale from '../PressableScale'
import { OBSERVATION_MAX, canConfirm, doneDetail, doneTitle, editsObservation, editsQuantities, iconOf, isPending, needsObservation, quantityError, statusLine, toneOf } from './assistantAction'

/**
 * Tarjeta de acción de Blessi (guía sección 6): Blessi propone aprobar, rechazar, cancelar o hacer un traslado, ajustar
 * un turno o programar, quitar la fecha o aprobar un lote, y la persona lo confirma o descarta aquí. Verde al aprobar o
 * programar, rojo al rechazar o quitar y azul al ajustar. Los botones ocupan todo el ancho y miden 48 px (táctil). Al aprobar se pueden bajar las cantidades por talla (nunca más de
 * lo enviado); al rechazar el motivo es obligatorio. Los errores 422 van junto a su campo y el general junto a los
 * botones. Resuelta, cancelada o vencida queda en una línea compacta con el resultado. Las reglas están en assistantAction.js.
 */
const makeStyles = (t) => ({
  card: { marginTop: 8, borderRadius: radius.card, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, overflow: 'hidden', shadowColor: t.shadowColor, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14 },
  headText: { flex: 1, fontFamily: font.interBold, fontSize: 14.5 },
  body: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 14, gap: 4 },
  reference: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  route: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  routeText: { fontFamily: font.interSemi, fontSize: 13, color: t.text },
  label: { fontFamily: font.interSemi, fontSize: 12.5, color: t.textMuted, marginTop: 10, marginBottom: 6 },
  sizes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  size: { width: 70, alignItems: 'center', gap: 4 },
  sizeName: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis },
  sizeInput: { width: 62, height: 40, borderWidth: 1, borderColor: t.border, borderRadius: radius.sm, textAlign: 'center', padding: 0, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis, backgroundColor: t.surface },
  sizeInputBad: { borderColor: t.danger },
  sizeSent: { fontFamily: font.inter, fontSize: 11, color: t.textMuted },
  sizeSentBad: { color: t.danger },
  sizeValue: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  textarea: { minHeight: 70, borderWidth: 1, borderColor: t.border, borderRadius: radius.sm, padding: 10, fontFamily: font.inter, fontSize: 14, color: t.text, backgroundColor: t.surface, textAlignVertical: 'top' },
  textareaBad: { borderColor: t.danger },
  counter: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, textAlign: 'right' },
  fieldError: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 4 },
  observationText: { fontFamily: font.inter, fontSize: 13, color: t.text },
  general: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 10, padding: 10, borderRadius: radius.sm, backgroundColor: t.dangerSoft },
  generalText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.dangerDark },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 12 },
  button: { flex: 1, minHeight: 48, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  cancel: { borderWidth: 1, borderColor: t.border, backgroundColor: t.surface },
  cancelText: { fontFamily: font.poppinsSemi, fontSize: 13.5, color: t.text },
  confirmText: { fontFamily: font.poppinsSemi, fontSize: 13.5, color: '#ffffff' },
  off: { opacity: 0.45 },
  lines: { gap: 4, marginTop: 8 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  lineText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.text },
  detail: { fontFamily: font.inter, fontSize: 12.5, color: t.textMuted },
  total: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis, marginTop: 8 },
  note: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 10 },
  done: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8, padding: 10, borderRadius: radius.card, borderWidth: 1, borderColor: t.border, backgroundColor: t.tertiaryBg },
  doneText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.text },
  doneLabel: { fontFamily: font.interBold },
})

// Primer mensaje de un error 422 cuyo campo empieza por `key` (quantities llega también como quantities.0.quantity)
const firstOf = (errors, key) => Object.entries(errors ?? {}).find(([name]) => name === key || name.startsWith(`${key}.`))?.[1]?.[0] ?? null

const initialValues = (action) => Object.fromEntries(action.sizes.map((size) => [size.sizeId, String(size.accepted ?? size.sent)]))

const ActionCard = ({ action, canWrite, onResolve }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [values, setValues] = useState(() => initialValues(action))
  const [observation, setObservation] = useState(action.observation ?? '')
  const [sending, setSending] = useState(null)
  const [errors, setErrors] = useState(null)
  const [general, setGeneral] = useState(null)
  const [now, setNow] = useState(() => Date.now())

  // Si vence mientras la persona la mira, se redibuja a la hora de vencimiento y pasa a «Venció»
  useEffect(() => {
    if (action.status !== 'pending' || !action.expiresAt) return undefined
    const wait = Date.parse(action.expiresAt) - Date.now()
    if (!(wait > 0)) return undefined
    const timer = setTimeout(() => setNow(Date.now()), Math.min(wait + 500, 2147483647))
    return () => clearTimeout(timer)
  }, [action.status, action.expiresAt])

  const tone = toneOf(action)
  const tint = theme.tints[tone]
  const strong = tone === 'green' ? theme.success : tone === 'red' ? theme.danger : theme.blue

  const header = (
    <View style={[styles.head, { backgroundColor: tint.bg }]}>
      <Feather name={iconOf(action)} size={17} color={tint.fg} />
      <Text style={[styles.headText, { color: tint.fg }]}>{action.title}</Text>
    </View>
  )

  const route =
    action.reference || action.from || action.to || action.detail ? (
      <>
        {action.reference ? <Text style={styles.reference}>{action.reference}</Text> : null}
        {action.from || action.to ? (
          <View style={styles.route}>
            <Text style={styles.routeText}>{action.from ?? '—'}</Text>
            <Feather name="arrow-right" size={14} color={theme.textMuted} />
            <Text style={styles.routeText}>{action.to ?? '—'}</Text>
          </View>
        ) : null}
        {action.detail ? <Text style={styles.detail}>{action.detail}</Text> : null}
        {action.target ? <Text style={styles.detail}>Pasa a la referencia {action.target}</Text> : null}
      </>
    ) : null

  // Estado final (hecho, cancelado, vencido o no se pudo): una línea compacta con el resultado
  if (!isPending(action, now)) {
    const line = statusLine(action, now)
    const tone = theme.tints[line.tone] ?? theme.tints.gray
    if (action.status === 'confirmed') {
      const done = theme.tints[toneOf(action)]
      return (
        <View style={styles.done}>
          <Feather name="check-circle" size={16} color={done.fg} style={{ marginTop: 1 }} />
          <Text style={styles.doneText}>
            <Text style={[styles.doneLabel, { color: done.fg }]}>{doneTitle(action)}</Text>
            {doneDetail(action) ? `\n${doneDetail(action)}` : ''}
          </Text>
        </View>
      )
    }
    return (
      <View style={styles.done}>
        <Feather name={line.icon} size={16} color={tone.fg} style={{ marginTop: 1 }} />
        <Text style={styles.doneText}>
          <Text style={[styles.doneLabel, { color: tone.fg }]}>{line.label}</Text>
          {` · ${action.title}${action.reference ? ` ${action.reference}` : ''}`}
          {line.text ? `\n${line.text}` : ''}
        </Text>
      </View>
    )
  }

  const send = action.kind === 'send'
  const curve = action.showCurve && !send
  const shownSizes = send ? action.sizes.filter((size) => Number(size.accepted ?? size.sent) > 0) : action.sizes
  const quantities = editsQuantities(action)
  const writable = canWrite && editsObservation(action)
  const required = needsObservation(action)
  const ready = canConfirm(action, values, observation, now)
  const quantitiesError = firstOf(errors, 'quantities')
  const observationError = firstOf(errors, 'observation')

  const changeValue = (sizeId, text) => {
    if (text !== '' && !/^\d+$/.test(text)) return
    setValues((current) => ({ ...current, [sizeId]: text }))
  }

  const resolve = async (decision) => {
    if (sending || (decision === 'confirm' && !ready)) return
    setSending(decision)
    setErrors(null)
    setGeneral(null)
    try {
      const clean = observation.trim().toUpperCase()
      await onResolve(action.messageId, decision, {
        ticket: action.ticket,
        quantities: quantities && !send ? action.sizes.map((size) => ({ size_id: size.sizeId, quantity: Number(values[size.sizeId]) })) : undefined,
        observation: clean || undefined,
      })
      setSending(null)
    } catch (error) {
      // 422: cada error junto a su campo; lo demás (ticket u otro problema) junto a los botones
      const fieldErrors = error?.errors ?? null
      setErrors(fieldErrors)
      const other = Object.entries(fieldErrors ?? {}).find(([name]) => !name.startsWith('observation') && (!curve || !name.startsWith('quantities')))?.[1]?.[0]
      if (!fieldErrors || other) setGeneral(other ?? error?.message ?? 'No fue posible completar la acción.')
      setSending(null)
    }
  }

  return (
    <View style={styles.card}>
      {header}
      <View style={styles.body}>
        {route}

        {!curve && !send && action.summary.length > 0 ? (
          <View style={styles.lines}>
            {action.summary.map((line) => (
              <View key={line} style={styles.line}>
                <Feather name="check" size={14} color={theme.textMuted} style={{ marginTop: 2 }} />
                <Text style={styles.lineText}>{line}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {(curve || send) && shownSizes.length > 0 ? (
          <>
            <Text style={styles.label}>{curve && quantities && canWrite ? 'Cantidades a aprobar (máximo lo enviado)' : 'Cantidades por talla'}</Text>
            <View style={styles.sizes}>
              {shownSizes.map((size) => {
                const bad = curve && quantities && canWrite ? quantityError(size, values[size.sizeId]) : null
                return (
                  <View key={size.sizeId} style={styles.size}>
                    <Text style={styles.sizeName}>{size.name}</Text>
                    {curve && quantities && canWrite ? (
                      <TextInput
                        style={[styles.sizeInput, bad && styles.sizeInputBad]}
                        value={values[size.sizeId] ?? ''}
                        onChangeText={(text) => changeValue(size.sizeId, text)}
                        keyboardType="number-pad"
                        selectTextOnFocus
                        editable={!sending}
                        accessibilityLabel={`Cantidad a aprobar de la talla ${size.name}`}
                      />
                    ) : (
                      <Text style={styles.sizeValue}>{size.accepted ?? size.sent}</Text>
                    )}
                    {send ? null : <Text style={[styles.sizeSent, bad && styles.sizeSentBad]}>{bad ?? `de ${size.sent}`}</Text>}
                  </View>
                )
              })}
            </View>
            {send ? <Text style={styles.total}>Total: {shownSizes.reduce((sum, size) => sum + Number(size.accepted ?? size.sent), 0)}</Text> : null}
            {quantitiesError ? <Text style={styles.fieldError}>{quantitiesError}</Text> : null}
          </>
        ) : null}

        {writable ? (
          <>
            <Text style={styles.label}>{required ? (action.kind === 'cancel' ? 'Motivo de la cancelación (obligatorio)' : 'Motivo del rechazo (obligatorio)') : 'Observación (opcional)'}</Text>
            <TextInput
              style={[styles.textarea, observationError && styles.textareaBad]}
              value={observation}
              onChangeText={(text) => setObservation(text.slice(0, OBSERVATION_MAX))}
              placeholder={required ? 'Escribe el motivo...' : 'Escribe una observación...'}
              placeholderTextColor={theme.gray400}
              multiline
              maxLength={OBSERVATION_MAX}
              autoCapitalize="characters"
              editable={!sending}
              accessibilityLabel={required ? 'Motivo del rechazo' : 'Observación'}
            />
            <Text style={styles.counter}>
              {observation.length}/{OBSERVATION_MAX}
            </Text>
            {observationError ? <Text style={styles.fieldError}>{observationError}</Text> : null}
          </>
        ) : action.observation ? (
          <>
            <Text style={styles.label}>Observación</Text>
            <Text style={styles.observationText}>{action.observation}</Text>
          </>
        ) : null}

        {general ? (
          <View style={styles.general}>
            <Feather name="alert-circle" size={15} color={theme.dangerDark} style={{ marginTop: 1 }} />
            <Text style={styles.generalText}>{general}</Text>
          </View>
        ) : null}

        {canWrite ? (
          <View style={styles.buttons}>
            <PressableScale scaleTo={0.97} style={[styles.button, styles.cancel, sending && styles.off]} onPress={() => resolve('cancel')} disabled={!!sending} accessibilityRole="button">
              {sending === 'cancel' ? <ActivityIndicator size="small" color={theme.text} /> : <Text style={styles.cancelText}>Descartar</Text>}
            </PressableScale>
            <PressableScale
              scaleTo={0.97}
              style={[styles.button, { backgroundColor: strong }, (!ready || sending) && styles.off]}
              onPress={() => resolve('confirm')}
              disabled={!ready || !!sending}
              accessibilityRole="button"
              accessibilityState={{ disabled: !ready || !!sending }}
            >
              {sending === 'confirm' ? <ActivityIndicator size="small" color="#ffffff" /> : <Text style={styles.confirmText}>{action.confirmLabel || 'Confirmar'}</Text>}
            </PressableScale>
          </View>
        ) : (
          <Text style={styles.note}>No tienes permiso para confirmar acciones de Blessi.</Text>
        )}
      </View>
    </View>
  )
}

export default ActionCard
