import { useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius } from '../../theme/layout'
import PressableScale from '../PressableScale'
import { bulkQuestion, bulkTitle, pendingActions, rowState, runSummary, toneOf } from './assistantAction'

/**
 * Muchos lotes a la vez (más de 5 tarjetas): un solo panel con una fila por lote en vez de una tarjeta cada uno. Cada fila
 * muestra referencia, corte, proceso y paso con su estado y dos botones táctiles (confirmar y cancelar); abajo van
 * «Cancelar todas» y «Confirmar todas», que recorren las tarjetas una por una y en orden (si una falla sigue con las demás)
 * y al final dicen cuántas se hicieron y cuáles fallaron. Las filas se apilan: nada se corta en pantalla angosta.
 */
const makeStyles = (t) => ({
  card: { marginTop: 8, borderRadius: radius.card, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14 },
  headTitle: { fontFamily: font.interBold, fontSize: 14.5 },
  headCount: { fontFamily: font.inter, fontSize: 12.5, marginTop: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: t.border },
  info: { flex: 1, minWidth: 0, gap: 2 },
  reference: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  step: { fontFamily: font.inter, fontSize: 12.5, color: t.textMuted },
  state: { alignSelf: 'flex-start', marginTop: 2, paddingVertical: 2, paddingHorizontal: 8, borderRadius: radius.chip },
  stateText: { fontFamily: font.interSemi, fontSize: 11.5 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 2 },
  rowButtons: { flexDirection: 'row', gap: 8 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  footer: { flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: t.border },
  button: { flex: 1, minHeight: 48, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, paddingHorizontal: 8 },
  cancel: { borderWidth: 1, borderColor: t.border, backgroundColor: t.surface },
  cancelText: { fontFamily: font.poppinsSemi, fontSize: 13.5, color: t.text },
  confirmText: { fontFamily: font.poppinsSemi, fontSize: 13.5, color: '#ffffff' },
  off: { opacity: 0.45 },
  summary: { padding: 12, gap: 4, borderTopWidth: 1, borderTopColor: t.border, backgroundColor: t.tertiaryBg },
  summaryTitle: { fontFamily: font.interBold, fontSize: 13, color: t.text },
  failed: { fontFamily: font.inter, fontSize: 12.5, color: t.danger },
})

const cutOf = (action) => action.lot?.cut ?? '-'
const referenceOf = (action) => action.lot?.reference ?? action.reference
const processOf = (action) => action.lot?.process ?? '-'
const stepOf = (action) => (action.from && action.to ? `${action.from} → ${action.to}` : (action.to ?? '-'))

const STATE_TONE = { pending: 'amber', confirmed: 'green', cancelled: 'gray', expired: 'gray', error: 'red' }

const ActionPanel = ({ actions, onResolve, canWrite }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const confirm = useConfirm()
  const [busy, setBusy] = useState(null)
  const [summary, setSummary] = useState(null)
  const pending = pendingActions(actions)
  const kind = actions[0].kind
  const tint = theme.tints[toneOf(actions[0])]
  const strong = toneOf(actions[0]) === 'red' ? theme.danger : toneOf(actions[0]) === 'green' ? theme.success : theme.blue

  const resolveOne = async (action, decision) => {
    try {
      return { action: await onResolve(action.messageId, decision, { ticket: action.ticket }) }
    } catch (error) {
      return { reason: Object.values(error?.errors ?? {}).flat().filter(Boolean)[0] ?? error?.message ?? 'No se pudo completar la acción.' }
    }
  }

  const runOne = async (action, decision) => {
    setBusy(action.ticket)
    await resolveOne(action, decision)
    setBusy(null)
  }

  // Recorre la confirmación de siempre, ticket por ticket y en orden; si una falla sigue con las demás
  const runAll = async (decision) => {
    const confirming = decision === 'confirm'
    const ok = await confirm({
      icon: 'question',
      title: confirming ? bulkQuestion(kind, pending.length) : `¿Cancelar ${pending.length} tarjetas?`,
      message: confirming ? 'Se confirman de una en una, en orden.' : 'No se hace ningún cambio en esos lotes.',
      question: '¿Deseas continuar?',
      confirmText: confirming ? 'Sí, confirmar' : 'Sí, cancelar',
      cancelText: 'Volver',
    })
    if (!ok) return
    setBusy('all')
    setSummary(null)
    const rows = []
    for (const action of pending) {
      const result = await resolveOne(action, decision)
      rows.push(result.action ? { ...result.action, reference: referenceOf(action) } : { ...action, reference: referenceOf(action), status: 'error', result: result.reason })
    }
    setBusy(null)
    setSummary({ decision, ...runSummary(rows) })
  }

  return (
    <View style={styles.card}>
      <View style={[styles.head, { backgroundColor: tint.bg }]}>
        <Feather name="shield" size={17} color={tint.fg} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.headTitle, { color: tint.fg }]}>{bulkTitle(kind)}</Text>
          <Text style={[styles.headCount, { color: tint.fg }]}>
            {actions.length} {actions.length === 1 ? 'lote' : 'lotes'}
            {pending.length !== actions.length ? ` · ${pending.length} por confirmar` : ''}
          </Text>
        </View>
      </View>

      {actions.map((action) => {
        const working = busy === action.ticket || busy === 'all'
        const state = theme.tints[STATE_TONE[action.status] ?? 'red']
        return (
          <View key={action.ticket} style={styles.row}>
            <View style={styles.info}>
              <Text style={styles.reference}>
                {referenceOf(action)} · {cutOf(action)}
              </Text>
              <Text style={styles.step}>
                {processOf(action)} · {stepOf(action)}
              </Text>
              <View style={[styles.state, { backgroundColor: state.bg }]}>
                <Text style={[styles.stateText, { color: state.fg }]}>{rowState(action)}</Text>
              </View>
              {action.status === 'error' ? <Text style={styles.error}>{action.result ?? 'No se pudo completar la acción.'}</Text> : null}
            </View>
            {action.status === 'pending' && canWrite ? (
              <View style={styles.rowButtons}>
                <PressableScale scaleTo={0.92} style={[styles.round, { borderColor: strong }, working && styles.off]} disabled={working || busy !== null} onPress={() => runOne(action, 'confirm')} accessibilityRole="button" accessibilityLabel={`Confirmar ${referenceOf(action)}`}>
                  {working ? <ActivityIndicator size="small" color={strong} /> : <Feather name="check" size={20} color={strong} />}
                </PressableScale>
                <PressableScale scaleTo={0.92} style={[styles.round, { borderColor: theme.border }, working && styles.off]} disabled={working || busy !== null} onPress={() => runOne(action, 'cancel')} accessibilityRole="button" accessibilityLabel={`Cancelar ${referenceOf(action)}`}>
                  <Feather name="x" size={20} color={theme.textMuted} />
                </PressableScale>
              </View>
            ) : null}
          </View>
        )
      })}

      {pending.length > 0 && canWrite ? (
        <View style={styles.footer}>
          <PressableScale scaleTo={0.97} style={[styles.button, styles.cancel, busy !== null && styles.off]} disabled={busy !== null} onPress={() => runAll('cancel')} accessibilityRole="button">
            <Text style={styles.cancelText}>Cancelar todas</Text>
          </PressableScale>
          <PressableScale scaleTo={0.97} style={[styles.button, { backgroundColor: strong }, busy !== null && styles.off]} disabled={busy !== null} onPress={() => runAll('confirm')} accessibilityRole="button">
            {busy === 'all' ? <ActivityIndicator size="small" color="#ffffff" /> : <Text style={styles.confirmText}>Confirmar todas ({pending.length})</Text>}
          </PressableScale>
        </View>
      ) : null}

      {summary ? (
        <View style={styles.summary} accessibilityRole="alert">
          <Text style={styles.summaryTitle}>
            {summary.decision === 'confirm' ? 'Confirmadas' : 'Canceladas'}: {summary.done}
            {summary.failed.length > 0 ? ` · Con error: ${summary.failed.length}` : ''}
          </Text>
          {summary.failed.map((item) => (
            <Text key={item.reference} style={styles.failed}>
              {item.reference}: {item.reason}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  )
}

export default ActionPanel
