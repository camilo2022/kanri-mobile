import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import HeroCard, { HeroChip, HeroText } from '../../components/HeroCard'
import IconBadge from '../../components/IconBadge'
import StatusPill from '../../components/StatusPill'
import CollapsibleCard from './CollapsibleCard'
import { CapacityNotice } from './ExtraPanels'
import { durationParts, personas, stopSecondsOf, unitMinutes } from './workstationMetrics'
import {
  activeOpenStop,
  clockOf,
  countdown,
  dateParts,
  nextShiftDay,
  formatClock,
  formatDateTime,
  formatMinutes,
  formatNumber,
  formatTime,
  referenceRows,
  ruleReason,
  shiftProgress,
  toDate,
  workStops,
} from './workstationModel'

/*
 * Tarjetas de la pantalla del puesto (equivalentes a los bloques de Register.js de la web). Cada una recibe solo
 * lo que muestra; la lógica de qué se puede hacer vive en la pantalla.
 */

const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 14, ...cardShadow },
  section: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.2, color: t.blueAccent },
  label: { fontFamily: font.interSemi, fontSize: 11, letterSpacing: 0.8, color: t.gray500 },
  strong: { fontFamily: font.montserratBold, fontSize: 16, color: t.text },
  small: { fontFamily: font.inter, fontSize: 12, color: t.gray500, lineHeight: 17 },
  bigValue: { fontFamily: font.montserratBold, fontSize: 20, color: t.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { flexGrow: 1, flexBasis: '45%', backgroundColor: t.gray50, borderRadius: 12, padding: 12, gap: 4 },
  dataRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: t.border, paddingVertical: 9 },
  dataLabel: { width: '40%', fontFamily: font.poppinsSemi, fontSize: 12, color: t.gray600 },
  dataValue: { flex: 1, fontFamily: font.interSemi, fontSize: 14, color: t.text },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: t.warningSoft, borderRadius: 12, padding: 12 },
  noticeError: { backgroundColor: t.dangerSoft },
  noticeText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.text, lineHeight: 19 },
  heroIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: t.infoSoft, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: t.gray200, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4, backgroundColor: t.blue },
  scanZone: {
    minHeight: 150,
    borderRadius: radius.card,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: t.border,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 8,
  },
  scanIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: t.infoSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  outlineBtn: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: t.border, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  outlineText: { fontFamily: font.poppinsSemi, fontSize: 14, color: t.text },
  stopBanner: { backgroundColor: t.warningSoft, borderRadius: 14, padding: 14, gap: 12 },
  stopClock: { fontFamily: font.montserratXBold, fontSize: 24, color: t.dangerDark },
  endBtn: { minHeight: 48, borderRadius: 12, backgroundColor: t.navy, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  endBtnText: { fontFamily: font.poppinsSemi, fontSize: 15, color: '#fff' },
  stopRow: { borderTopWidth: 1, borderTopColor: t.border, paddingVertical: 9, gap: 2 },
  stopName: { fontFamily: font.interSemi, fontSize: 14, color: t.text },
  success: { backgroundColor: t.successSoft, borderRadius: 12, padding: 12, flexDirection: 'row', gap: 10 },
  efficiency: { fontFamily: font.montserratXBold, fontSize: 34, color: t.successDark },
  unit: { fontFamily: font.inter, fontSize: 14, color: t.gray500 },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroBadge: { width: 48, height: 48, borderRadius: 16, backgroundColor: t.onBrandSoft, borderWidth: 1, borderColor: t.onBrandBorder, alignItems: 'center', justifyContent: 'center' },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  heroProgress: { marginTop: 14, gap: 6 },
  heroTrack: { height: 6, borderRadius: 3, backgroundColor: t.onBrandSoft, overflow: 'hidden' },
  heroFill: { height: 6, borderRadius: 3, backgroundColor: t.onBrand },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  nextBody: { flex: 1, gap: 2 },
  nextLabel: { fontFamily: font.poppinsSemi, fontSize: 11, letterSpacing: 0.8, color: t.textMuted },
  nextWhen: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  nextHint: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, lineHeight: 19 },
})

/** Aviso dentro de una tarjeta (advertencias y errores). */
export const Notice = ({ icon = 'alert-triangle', text, error = false }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={[styles.notice, error && styles.noticeError]}>
      <Feather name={icon} size={16} color={error ? '#991b1b' : '#856404'} style={{ marginTop: 2 }} />
      <Text style={styles.noticeText}>{text}</Text>
    </View>
  )
}

/**
 * Encabezado de la pantalla con el degradado de marca: puesto y proceso y, si hay turno abierto, el día, el horario
 * con su avance, la meta por hora y el estado (en curso o ya terminado si el trabajo sigue después del fin). Sin turno
 * abierto (`closed`) muestra el puesto con la etiqueta "Sin turno abierto"; la tarjeta del próximo turno va aparte
 * (NextShiftCard), como en la web.
 *
 * @param {Object} [station] - Puesto con turno abierto ({ workstation, shift })
 * @param {Object} [closed] - Puesto sin turno abierto ({ workstation, process, next })
 * @param {Date} now
 */
// `title`: nombre a mostrar (con compañeros del +1, "PARCHE + RELOJERA", como workstationNames de la web)
export const StationHero = ({ station, closed, now, title }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const ws = station?.workstation ?? closed?.workstation ?? {}
  const shift = station?.shift ?? null
  // "CONFECCION › EMBONADO › PARCHE" sin el nombre del puesto: "CONFECCION › EMBONADO"
  const parentPath = ws.path?.split(' › ').slice(0, -1).join(' › ')
  const progress = shift ? shiftProgress(shift, now) : null
  const date = shift ? dateParts(shift.date) : null
  const over = progress ? progress.percentage >= 100 : false

  return (
    <HeroCard>
      <View style={styles.heroHead}>
        <View style={styles.heroBadge}>
          <Feather name="tool" size={22} color={theme.onBrand} />
        </View>
        <View style={{ flex: 1 }}>
          <HeroText variant="kicker">PROCESO ACTUAL</HeroText>
          {/* La cadena solo cuando el puesto es un subproceso u operación (en un proceso repetiría el nombre) */}
          {ws.type !== 'process' && parentPath ? <HeroText variant="muted">{parentPath}</HeroText> : null}
          <HeroText variant="title">{title || ws.name || '—'}</HeroText>
        </View>
      </View>

      <View style={styles.heroChips}>
        <HeroChip icon={<Feather name="clock" size={13} color={theme.onBrand} />} value={clockOf(now)} label="hora actual" />
        {shift ? (
          <>
            <HeroChip
              icon={<Feather name={over ? 'alert-circle' : 'check-circle'} size={13} color={theme.onBrand} />}
              label={over ? 'Turno terminado' : 'Turno en curso'}
            />
            <HeroChip icon={<Feather name="calendar" size={13} color={theme.onBrand} />} label={`${date.weekday}, ${date.day}`} />
            {shift.settings?.goal_hour ? (
              <HeroChip icon={<Feather name="target" size={13} color={theme.onBrand} />} value={shift.settings.goal_hour} label="uds/hora" />
            ) : null}
          </>
        ) : (
          <HeroChip icon={<Feather name="moon" size={13} color={theme.onBrand} />} label="Sin turno abierto" />
        )}
      </View>

      {shift ? (
        <View style={styles.heroProgress}>
          <HeroText variant="muted">
            {formatTime(shift.start_time)} → {formatTime(shift.end_time)} · {progress.text}
          </HeroText>
          <View style={styles.heroTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress.percentage }}>
            <View style={[styles.heroFill, { width: `${progress.percentage}%` }]} />
          </View>
        </View>
      ) : null}
    </HeroCard>
  )
}

/** Próximo turno del proceso (o que no hay ninguno programado) cuando el puesto no tiene turno abierto. */
export const NextShiftCard = ({ closed, now }) => {
  const styles = useStyles(makeStyles)
  const next = closed?.next
  return (
    <View style={styles.card}>
      <View style={styles.nextRow}>
        <IconBadge icon="clock" tint={next ? 'amber' : 'gray'} size={52} />
        <View style={styles.nextBody}>
          <Text style={styles.nextLabel}>PRÓXIMO TURNO</Text>
          {next ? (
            <>
              <Text style={styles.nextWhen}>
                {nextShiftDay(next.date, now)} a las {formatTime(next.start_time)}
              </Text>
              <Text style={styles.nextHint}>{countdown(new Date(`${next.date}T${next.start_time}`), now)}</Text>
            </>
          ) : (
            <Text style={styles.nextWhen}>Sin turnos programados</Text>
          )}
        </View>
      </View>
      <Text style={styles.nextHint}>
        {next
          ? `No hay un turno abierto ahora para el proceso ${closed?.process?.name ?? ''}. La pantalla se actualiza sola cuando empiece.`
          : `El proceso ${closed?.process?.name ?? ''} no tiene turnos próximos. Pide al líder que programe uno.`}
      </Text>
    </View>
  )
}

/** Resultado del último trabajo finalizado: eficiencia, unidades, tiempos y cómo se calculó. */
export const ResultCard = ({ result }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Feather name="check-circle" size={18} color="#166534" />
        <Text style={styles.section}>TRABAJO TERMINADO</Text>
      </View>
      <View style={styles.success}>
        <Feather name="award" size={18} color="#166534" style={{ marginTop: 2 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.strong}>
            {result.creates_ingress
              ? `Referencia ${result.reference ?? ''}: el ingreso quedó pendiente de aprobación en Movimientos.`
              : `Referencia ${result.reference ?? ''}: trabajo finalizado en este puesto.`}
          </Text>
          <Text style={styles.small}>
            Tiempo estándar {formatNumber(result.standard_minutes)} min-persona ÷ tiempo trabajado{' '}
            {formatNumber(result.worked_minutes)} min-persona ({formatNumber(result.available_minutes)} disponibles −{' '}
            {formatNumber(result.dead_minutes)} en paradas).
          </Text>
        </View>
      </View>
      <View style={styles.grid}>
        <View style={styles.stat}>
          <Text style={styles.label}>EFICIENCIA</Text>
          <Text style={styles.efficiency}>
            {result.efficiency === null ? '—' : formatNumber(result.efficiency)}
            <Text style={styles.unit}>%</Text>
          </Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.label}>UNIDADES</Text>
          <Text style={styles.bigValue}>{formatNumber(result.units)}</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.label}>TIEMPO</Text>
          <Text style={styles.strong}>{formatMinutes(result.duration_minutes)}</Text>
          <Text style={styles.small}>
            {formatDateTime(result.start)} a {formatDateTime(result.end)}
          </Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.label}>EN PARADAS</Text>
          <Text style={styles.strong}>{formatMinutes(result.stop_minutes)}</Text>
          <Text style={styles.small}>
            {formatNumber(result.people)} {Number(result.people) === 1 ? 'persona' : 'personas'}
          </Text>
        </View>
      </View>
    </View>
  )
}

/** Referencia escaneada (o la del trabajo en curso), con su tabla de datos; o la zona para escanear. */
export const ReferenceCard = ({ current, hasWork, scanning, loading, error, hasResult, onScan }) => {
  const styles = useStyles(makeStyles)
  const { left, right } = current ? referenceRows(current) : { left: [], right: [] }

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Feather name="package" size={16} color="#0934a8" />
        <Text style={styles.section}>REFERENCIA</Text>
      </View>
      {loading ? (
        <View style={{ alignItems: 'center', paddingVertical: 28, gap: 10 }}>
          <ActivityIndicator color="#0934a8" />
          <Text style={styles.small}>Buscando la referencia...</Text>
        </View>
      ) : current ? (
        <>
          <View style={[styles.row, { justifyContent: 'space-between', alignItems: 'flex-start' }]}>
            <View>
              <Text style={styles.label}>{hasWork ? 'SE ESTÁ TRABAJANDO LA REFERENCIA' : 'REFERENCIA ESCANEADA'}</Text>
              <Text style={styles.bigValue}>{[current.reference?.code, current.production_order?.lot].filter(Boolean).join('-') || '—'}</Text>
            </View>
            {/* Con un trabajo en curso la referencia no se cambia: se finaliza el trabajo */}
            {!hasWork ? (
              <Pressable
                style={styles.outlineBtn}
                onPress={onScan}
                disabled={scanning}
                accessibilityRole="button"
                accessibilityLabel="Cambiar la referencia escaneando otra ficha"
              >
                <Feather name="refresh-cw" size={14} color="#334155" />
                <Text style={styles.outlineText}>Cambiar</Text>
              </Pressable>
            ) : null}
          </View>
          <View>
            {[...left, ...right].map(([label, value]) => (
              <View key={label} style={styles.dataRow}>
                <Text style={styles.dataLabel}>{label}</Text>
                <Text style={styles.dataValue}>{value ?? '—'}</Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <Pressable
          style={({ pressed }) => [styles.scanZone, pressed && { opacity: 0.8 }]}
          onPress={onScan}
          disabled={scanning}
          accessibilityRole="button"
          accessibilityLabel="Escanear la ficha técnica"
        >
          <View style={styles.scanIcon}>
            <Feather name="maximize" size={28} color="#0934a8" />
          </View>
          <Text style={styles.strong}>{hasResult ? 'Escanear siguiente referencia' : 'Seleccionar referencia'}</Text>
          <Text style={styles.small}>Toca aquí y escanea el QR de la ficha técnica impresa</Text>
        </Pressable>
      )}
      {error ? <Notice text={error} error /> : null}
    </View>
  )
}

/**
 * Regla estándar que aplica a la referencia en este puesto. Antes de iniciar muestra el tiempo por persona (con su
 * multiplicador, por ejemplo botones) y el tiempo total para las personas elegidas; con el trabajo en curso, el tiempo
 * total y la hora a la que deberían terminar (Create.js de la web). Por unidades y sin meta, solo el tiempo por persona y,
 * si son varias, cada cuánto sale una prenda.
 *
 * @param {Object} info - ruleInfo(work, scanned, people)
 * @param {Object} [capacity] - capacityNotice(scanned, people): aviso cuando la regla no tiene tiempo para las personas
 * @param {Object} [work] - Trabajo en curso
 * @param {number} [stopSeconds] - Segundos detenido el trabajo (para la hora de fin con las paradas)
 */
export const RuleCard = ({ current, info, capacity, work, now, stopSeconds = 0 }) => {
  const styles = useStyles(makeStyles)
  const rule = info?.rule
  const shown = info?.shown
  const perPerson = info?.perPerson
  const quotaMinutes = info?.quotaMinutes
  const timeUnit = (unit) => (unit === 'min' ? 'min' : 'seg')
  // Con el trabajo en curso, el cuadro de tiempo solo sale si la regla lo da
  const showTotal = !!shown?.people
  const estimateMinutes = quotaMinutes ?? (shown?.time ? unitMinutes(shown.time, shown.time_unit) : null)
  // Por unidades y sin meta, el tiempo es el de una persona en una prenda: no dice a qué hora terminan
  const perUnit = !!info?.perUnit
  const finishAt = work && estimateMinutes !== null && !perUnit ? new Date(toDate(work.start).getTime() + (estimateMinutes * 60 + stopSeconds) * 1000) : null
  const parts = quotaMinutes !== null && quotaMinutes !== undefined ? durationParts(quotaMinutes) : null

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Feather name="target" size={16} color="#0934a8" />
        <Text style={styles.section}>REGLA ESTÁNDAR</Text>
      </View>
      {!current ? (
        <Text style={styles.small}>Escanea la referencia para ver la regla estándar que aplica.</Text>
      ) : !rule ? (
        <Notice text="No hay una regla estándar para esta referencia en este puesto. Pide que la configuren antes de iniciar." />
      ) : (
        <>
          {!work && !perUnit && perPerson?.time !== null && perPerson?.time !== undefined ? (
            <View style={styles.grid}>
              <View style={styles.stat}>
                <Text style={styles.label}>PERSONA</Text>
                <Text style={styles.bigValue}>1</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.label}>TIEMPO POR PERSONA</Text>
                <Text style={styles.bigValue}>
                  {formatNumber(perPerson.time)}
                  <Text style={styles.unit}> {timeUnit(perPerson.time_unit)}</Text>
                </Text>
                {info.factor !== 1 ? (
                  <Text style={styles.small}>
                    {formatNumber(perPerson.rule_time)} × {formatNumber(info.factor)} {String(info.multiplier?.label ?? '').toLowerCase()}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}
          {showTotal ? (
            <View style={styles.stat}>
              <Text style={styles.label}>{perUnit ? 'TIEMPO POR PERSONA' : info.byUnits ? 'TIEMPO TOTAL' : 'TIEMPO ESTIMADO'}</Text>
              {parts ? (
                <Text style={styles.bigValue}>
                  {parts.hours > 0 ? (
                    <>
                      {parts.hours}
                      <Text style={styles.unit}> h </Text>
                    </>
                  ) : null}
                  {parts.minutes}
                  <Text style={styles.unit}> min</Text>
                </Text>
              ) : (
                <Text style={styles.bigValue}>
                  {formatNumber(perUnit ? perPerson.time : shown.time)}
                  <Text style={styles.unit}> {timeUnit(perUnit ? perPerson.time_unit : shown.time_unit)}</Text>
                </Text>
              )}
              <Text style={styles.small}>
                {perUnit
                  ? info.factor !== 1
                    ? `Una prenda por persona: ${formatNumber(perPerson.rule_time)} × ${formatNumber(info.factor)} ${String(info.multiplier?.label ?? '').toLowerCase()}`
                    : 'Lo que tarda una persona en una prenda'
                  : parts
                    ? `${formatNumber(info.quota)} unidades × ${formatNumber(perPerson.time)} ${timeUnit(perPerson.time_unit)} ÷ ${personas(shown.people)}`
                    : `Para ${personas(shown.people)}`}
              </Text>
              {perUnit && info.groupPace !== null ? (
                <Text style={[styles.small, { fontFamily: font.interSemi }]}>
                  Con {info.groupPeople} personas trabajando a la vez sale una prenda cada {formatNumber(info.groupPace)} {timeUnit(perPerson.time_unit)}
                </Text>
              ) : null}
              {finishAt ? (
                <Text style={[styles.small, { fontFamily: font.interSemi }]}>
                  Deberían terminar a las {formatTime(`${String(finishAt.getHours()).padStart(2, '0')}:${String(finishAt.getMinutes()).padStart(2, '0')}`)}
                  {stopSeconds > 0 ? ' (con las paradas)' : ''}
                </Text>
              ) : null}
            </View>
          ) : null}
          {!work ? <CapacityNotice notice={capacity} /> : null}
          <View style={styles.row}>
            <Feather name="check-circle" size={16} color="#16a34a" style={{ alignSelf: 'flex-start' }} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.strong}>{rule.name}</Text>
              {rule.points !== null && rule.points !== undefined ? <Text style={styles.small}>{ruleReason(rule)}</Text> : null}
            </View>
          </View>
        </>
      )}
    </View>
  )
}

/** Trabajo en curso: solo el tiempo trabajando (sin paradas) y el tiempo en paradas, con segundos, y el fin de turno. */
export const WorkCard = ({ work, now }) => {
  const styles = useStyles(makeStyles)
  const openStop = activeOpenStop(work, now)
  const stopSeconds = stopSecondsOf(work, now)
  const worked = Math.max(0, (now - toDate(work.start)) / 1000 - stopSeconds)
  const shiftOver = !!work.shift_end && now >= toDate(work.shift_end)

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Feather name="play-circle" size={16} color="#0934a8" />
        <Text style={styles.section}>TRABAJO EN CURSO</Text>
      </View>

      {!openStop && shiftOver ? (
        <Notice icon="clock" text={`El turno terminó a las ${formatDateTime(work.shift_end)}. Finaliza el trabajo: el cierre oficial queda a esa hora.`} />
      ) : null}

      <View style={styles.grid}>
        <View style={styles.stat}>
          <Text style={styles.label}>{openStop ? 'EN PAUSA' : 'TIEMPO TRABAJANDO'}</Text>
          <Text style={styles.bigValue}>{formatClock(worked)}</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.label}>TIEMPO EN PARADAS</Text>
          <Text style={styles.bigValue}>{formatClock(stopSeconds)}</Text>
        </View>
      </View>
    </View>
  )
}

/**
 * Parada en curso (programada, automática o no programada) con su reloj y «Terminar parada». Va entre «Esta
 * referencia» y las unidades, donde se está trabajando.
 */
export const StopBanner = ({ work, now, busy, onEndStop }) => {
  const styles = useStyles(makeStyles)
  const openStop = activeOpenStop(work, now)
  if (!openStop) return null
  const programmed = openStop.type === 'programmed'
  const title = programmed ? 'PARADA PROGRAMADA' : openStop.automatic ? 'PARADA AUTOMÁTICA' : 'EN PARADA'
  return (
    <View style={styles.stopBanner}>
      <View style={styles.row}>
        <Feather name="pause-circle" size={26} color="#856404" />
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>{title}</Text>
          <Text style={styles.strong}>{openStop.name}</Text>
          <Text style={styles.small}>
            Desde las {formatDateTime(openStop.start)}
            {programmed ? ` · termina sola a las ${formatDateTime(openStop.end)}` : ''}
            {openStop.automatic ? ` · se quita sola cuando ${work.units_limit?.from ?? 'el otro puesto'} suelte unidades` : ''}
            {' · '}No se puede finalizar el trabajo en parada.
          </Text>
        </View>
      </View>
      <Text style={styles.stopClock}>
        {programmed && openStop.end ? formatClock(Math.max(0, toDate(openStop.end) - now) / 1000) : formatClock((now - toDate(openStop.start)) / 1000)}
      </Text>
      {!programmed && !openStop.automatic ? (
        <Pressable
          style={({ pressed }) => [styles.endBtn, (busy || pressed) && { opacity: 0.85 }]}
          onPress={onEndStop}
          disabled={busy}
          accessibilityRole="button"
        >
          <Feather name="play" size={16} color="#fff" />
          <Text style={styles.endBtnText}>Terminar parada</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

/** Paradas del trabajo en curso (acordeón): cada una con su tipo, inicio y fin. */
export const StopsCard = ({ work, shift }) => {
  const styles = useStyles(makeStyles)
  const stops = workStops(shift, work)
  if (!stops.length) return null
  return (
    <CollapsibleCard icon="pause-circle" tint="amber" title="Paradas" aside={<StatusPill label={String(stops.length)} tone="warning" />}>
      <View>
        {stops.map((stop, index) => (
          <View key={`${stop.type}-${stop.stop_id}-${index}`} style={styles.stopRow}>
            <Text style={styles.stopName}>{stop.name}</Text>
            <Text style={styles.small}>
              {stop.type === 'programmed' ? 'Programada' : 'No programada'} · {formatDateTime(stop.start)} a {stop.end ? formatDateTime(stop.end) : 'En curso'}
            </Text>
          </View>
        ))}
      </View>
    </CollapsibleCard>
  )
}
