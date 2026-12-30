import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { brandShadow, cardShadow, radius } from '../../theme/layout'
import Gradient from '../../components/Gradient'
import PressableScale from '../../components/PressableScale'
import StatusPill from '../../components/StatusPill'
import CardHead from './CardHead'
import { activeOpenStop, formatNumber, toDate } from './workstationModel'

const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.lg, padding: 16, gap: 14, ...cardShadow },
  counter: { alignItems: 'center', gap: 2, paddingVertical: 4 },
  produced: { fontFamily: font.montserratXBold, fontSize: 48, color: t.textEmphasis, letterSpacing: -1 },
  producedLabel: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  buttons: { flexDirection: 'row', gap: 12 },
  plusWrap: { flex: 2, borderRadius: radius.lg, ...brandShadow },
  plus: { minHeight: 76, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, overflow: 'hidden' },
  plusText: { fontFamily: font.montserratXBold, fontSize: 30, color: t.onBrand },
  minus: {
    flex: 1,
    minHeight: 76,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: t.borderStrong,
    backgroundColor: t.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  minusText: { fontFamily: font.montserratBold, fontSize: 20, color: t.text },
  disabled: { opacity: 0.45 },
  details: { gap: 12, borderTopWidth: 1, borderTopColor: t.border, paddingTop: 14 },
  detail: { gap: 6 },
  detailHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  detailName: { flex: 1, fontFamily: font.interSemi, fontSize: 13, color: t.text },
  detailValue: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis },
  track: { height: 8, borderRadius: 4, backgroundColor: t.gray200, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: t.blue },
  fillDone: { backgroundColor: t.success },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: t.warningSoft, borderRadius: radius.card, padding: 12 },
  alertBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: t.dangerSoft, borderRadius: radius.card, padding: 12 },
  alertText: { flex: 1, fontFamily: font.interSemi, fontSize: 13, color: t.dangerDark, lineHeight: 19 },
  tapError: { fontFamily: font.interSemi, fontSize: 13, color: t.danger, lineHeight: 19, textAlign: 'center' },
  noticeText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.warningDark, lineHeight: 19 },
  companionsTitle: { fontFamily: font.poppinsSemi, fontSize: 11, letterSpacing: 0.8, color: t.textMuted },
  companion: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
})

/**
 * Contador de unidades del trabajo en curso en procesos medidos por unidades (panel de +1 de la web): +1 suma en el
 * contador del lote y en el registro; −1 quita la última unidad de este registro. Los puestos que digitan el total al
 * finalizar (total_at_finish) solo ven el aviso. Abajo, el avance de cada destino del lote (el que se está llenando
 * va marcado). Se puede tocar +1 varias veces seguidas: los toques se envían en cola; si uno falla, `tapError` lo dice.
 */
// Un puesto del +1 todavía suma si su lote no está completo y el puesto anterior le ha soltado unidades
const canPlusRow = (row) => !!row.counters?.current && !(row.units_limit?.available < 1)

const UnitCounter = ({ work, now, busy, onPlus, onMinus, tapError, quota: quotaProp, stationName }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const counters = work.counters
  const shiftOver = !!work.shift_end && now >= toDate(work.shift_end)
  const openStop = activeOpenStop(work, now)
  const limit = work.units_limit
  // El mismo grupo trabaja a la vez otros puestos del lote (PARCHE + RELOJERA, `companions`): el +1 suma en todos, así
  // que se puede sumar mientras alguno de ellos pueda (como plusRows / plusOpen de la web)
  const plusRows = [{ ...work, name: stationName }, ...(work.companions ?? [])]
  const plusOpen = plusRows.some(canPlusRow)
  const limitReached = !!limit && limit.available < 1 && !plusOpen
  const plusDisabled = busy || !plusOpen || !!openStop || shiftOver
  const minusDisabled = busy || !plusRows.some((row) => Number(row.produced) > 0)
  // Meta: la programada o, en puestos que cuentan al final, lo que le falta a la curva del lote (ruleInfo)
  const quota = quotaProp ?? work.scheduled?.units
  const hasQuota = quota !== undefined && quota !== null
  const quotaReached = hasQuota && Number(work.produced) >= Number(quota)
  const batchDone = !counters?.current && counters?.received > 0 && !plusOpen

  return (
    <View style={styles.card}>
      <CardHead
        icon="hash"
        tint="green"
        title="Unidades"
        subtitle={hasQuota ? `Meta: ${formatNumber(quota)} de ${formatNumber(counters?.received)} de la referencia` : 'Lo que llevan en este trabajo'}
        aside={shiftOver ? <StatusPill label="Turno terminado" tone="warning" /> : null}
      />

      {batchDone ? (
        <View style={styles.alertBox}>
          <Feather name="ban" size={16} color={theme.dangerDark} style={{ marginTop: 2 }} />
          <Text style={styles.alertText}>
            ¡El lote ya se trabajó completo! Se hicieron las {formatNumber(counters.received)} unidades. Ya no se puede trabajar más: finaliza este registro de trabajo.
          </Text>
        </View>
      ) : null}
      {limitReached ? (
        <View style={styles.alertBox}>
          <Feather name="ban" size={16} color={theme.dangerDark} style={{ marginTop: 2 }} />
          <Text style={styles.alertText}>
            Ya hicieron todas las unidades disponibles ({formatNumber(limit.limit)}). {limit.from} todavía no ha soltado más.
          </Text>
        </View>
      ) : null}
      {limit ? (
        <Text style={styles.producedLabel}>
          Disponibles: <Text style={styles.detailValue}>{formatNumber(limit.limit)}</Text> de {limit.from}
        </Text>
      ) : null}
      {quotaReached ? (
        <Text style={[styles.producedLabel, { color: theme.successDark }]}>
          {Number(work.produced) > Number(quota) ? `¡Meta cumplida y ${formatNumber(Number(work.produced) - Number(quota))} de más!` : '¡Meta cumplida! Puedes seguir y ayudar'}
        </Text>
      ) : null}

      <View style={styles.counter}>
        <Text style={styles.produced}>{formatNumber(work.produced)}</Text>
        <Text style={styles.producedLabel}>{Number(work.produced) === 1 ? 'unidad hecha' : 'unidades hechas'}</Text>
      </View>

      {work.total_at_finish ? (
        <View style={styles.notice}>
          <Feather name="info" size={16} color={theme.warningDark} style={{ marginTop: 2 }} />
          <Text style={styles.noticeText}>Este puesto no cuenta con +1: al finalizar digitas cuántas unidades hicieron.</Text>
        </View>
      ) : (
        <View style={styles.buttons}>
          <PressableScale
            style={[styles.plusWrap, plusDisabled && styles.disabled]}
            onPress={onPlus}
            disabled={plusDisabled}
            accessibilityRole="button"
            accessibilityLabel="Sumar una unidad"
          >
            <Gradient colors={theme.gradients.brand} direction="horizontal" style={styles.plus}>
              <Feather name="plus" size={28} color={theme.onBrand} />
              <Text style={styles.plusText}>1</Text>
            </Gradient>
          </PressableScale>
          <PressableScale
            style={[styles.minus, minusDisabled && styles.disabled]}
            onPress={onMinus}
            disabled={minusDisabled}
            accessibilityRole="button"
            accessibilityLabel="Restar una unidad"
          >
            <Feather name="minus" size={18} color={theme.text} />
            <Text style={styles.minusText}>1</Text>
          </PressableScale>
        </View>
      )}

      {tapError ? <Text style={styles.tapError}>No se pudo contar: {tapError}</Text> : null}

      {counters?.details?.length ? (
        <View style={styles.details}>
          {counters.details.map((detail) => {
            const current = detail.movement_detail_id === counters.current
            const percentage = detail.received ? Math.min((detail.produced / detail.received) * 100, 100) : 0
            return (
              <View key={detail.movement_detail_id} style={styles.detail}>
                <View style={styles.detailHead}>
                  <Text style={styles.detailName} numberOfLines={1}>
                    {detail.destination}
                  </Text>
                  {current ? <StatusPill label="Llenando" tone="info" /> : null}
                  <Text style={styles.detailValue}>
                    {formatNumber(detail.produced)} / {formatNumber(detail.received)}
                  </Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${percentage}%` }, percentage >= 100 && styles.fillDone]} />
                </View>
              </View>
            )
          })}
        </View>
      ) : null}

      {plusRows.length > 1 ? (
        <View style={styles.details}>
          <Text style={styles.companionsTitle}>EL +1 SUMA EN</Text>
          {plusRows.map((row) => (
            <View key={row.id} style={styles.companion}>
              <Text style={styles.detailName} numberOfLines={1}>
                {row.name ?? '—'}
              </Text>
              <StatusPill
                label={!row.counters?.current ? 'Lote completo' : row.units_limit?.available < 1 ? `Esperando a ${row.units_limit.from}` : 'Sumando'}
                tone={!row.counters?.current ? 'gray' : row.units_limit?.available < 1 ? 'warning' : 'success'}
              />
              <Text style={styles.detailValue}>
                {formatNumber(row.produced)}
                {row.scheduled?.units !== undefined && row.scheduled?.units !== null ? ` / ${formatNumber(row.scheduled.units)}` : ''}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {counters ? (
        <Text style={styles.producedLabel}>
          El lote va en {formatNumber(counters.produced)} de {formatNumber(counters.received)} unidades recibidas.
          {!counters.current ? ' El lote está completo: finaliza el trabajo.' : ''}
        </Text>
      ) : null}
    </View>
  )
}

export default UnitCounter
