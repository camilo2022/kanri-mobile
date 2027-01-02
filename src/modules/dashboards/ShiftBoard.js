import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import Svg, { Circle } from "react-native-svg";
import EmptyState from "../../components/EmptyState";
import PressableScale from "../../components/PressableScale";
import FilterChips from "../../components/FilterChips";
import EfficiencyFace from "../../components/EfficiencyFace";
import SectionTitle from "../../components/SectionTitle";
import StatusPill from "../../components/StatusPill";
import { useStyles, useTheme } from "../../theme/ThemeContext";
import { font } from "../../theme/fonts";
import { cardShadow, radius } from "../../theme/layout";
import { tintByKey } from "../../theme/tints";
import {
  formatMinutes,
  formatNumber,
  formatPercent,
} from "../productivity/format";
import { programsChain } from "../productivity/processWorkstations";
import { buildCompliance } from "./planCompliance";
import {
  EFFICIENCY_LOOK,
  buildDashboard,
  clockOf,
  efficiencyLevel,
  efficiencyMessages,
  programmedGoal,
  subprocessTabs,
  today,
} from "./shiftDashboard";

/**
 * Tablero de un turno (components/ShiftDashboard.js de la web) adaptado al celular: en vez de tres tablas anchas,
 * tarjetas. Arriba el resumen del turno (eficiencia con su carita, producido, referencias, personas y tiempo); luego
 * «Hora a hora» (una tarjeta por franja con los puestos que trabajaron en ella), «Por referencia» y «Por tipo de
 * prenda». Las pestañas por subproceso filtran los registros, como en la web.
 *
 * @param {Object} shift - Turno con sus productivity_details (GET /productivity/find/{id})
 * @param {Object} process - Proceso con subprocesos y operaciones (GET /workflow/processes/find/{id})
 * @param {number} [updatedAt] - Marca de tiempo de la última consulta
 */
const makeStyles = (t) => ({
  summary: {
    backgroundColor: t.surface,
    borderRadius: radius.lg,
    padding: 16,
    gap: 14,
    ...cardShadow,
  },
  summaryTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  summaryValue: {
    fontFamily: font.montserratXBold,
    fontSize: 30,
    color: t.textEmphasis,
    letterSpacing: -0.5,
  },
  summaryLabel: {
    fontFamily: font.inter,
    fontSize: 13,
    color: t.textMuted,
    marginTop: -2,
  },
  summaryStats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: {
    flex: 1,
    minWidth: 96,
    backgroundColor: t.surfaceAlt,
    borderRadius: radius.input,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  statValue: {
    fontFamily: font.montserratBold,
    fontSize: 16,
    color: t.textEmphasis,
  },
  statLabel: { fontFamily: font.inter, fontSize: 11, color: t.textMuted },
  updated: {
    fontFamily: font.inter,
    fontSize: 11,
    color: t.textMuted,
    textAlign: "right",
  },
  card: {
    backgroundColor: t.surface,
    borderRadius: radius.card,
    padding: 14,
    gap: 10,
    marginBottom: 12,
    ...cardShadow,
  },
  cardCurrent: { borderWidth: 1.5, borderColor: t.blue },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  cardTitle: {
    fontFamily: font.montserratBold,
    fontSize: 15,
    color: t.textEmphasis,
    flexShrink: 1,
  },
  cardSub: {
    fontFamily: font.inter,
    fontSize: 12,
    color: t.textMuted,
    marginTop: 1,
  },
  row: { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 10, gap: 6 },
  rowHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  rowTitle: {
    fontFamily: font.montserratSemi,
    fontSize: 14,
    color: t.textEmphasis,
    flex: 1,
  },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  lineText: { fontFamily: font.inter, fontSize: 12, color: t.gray700 },
  dot: { fontFamily: font.inter, fontSize: 12, color: t.gray400 },
  produced: {
    fontFamily: font.montserratBold,
    fontSize: 13,
    color: t.textEmphasis,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: t.border,
    paddingTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  footerLabel: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.gray600 },
  footerValue: {
    fontFamily: font.montserratBold,
    fontSize: 14,
    color: t.textEmphasis,
  },
  total: { backgroundColor: t.infoSoft },
  goalRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  goalLabel: {
    width: 70,
    fontFamily: font.inter,
    fontSize: 12,
    color: t.textMuted,
  },
  goalTrack: {
    flex: 1,
    height: 12,
    borderRadius: 6,
    backgroundColor: t.surfaceAlt,
    overflow: "hidden",
  },
  goalBar: { height: 12, borderRadius: 6 },
  goalNow: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: t.textEmphasis,
  },
  hourGoal: { gap: 6 },
  hourGoalHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  hourGoalTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: t.surfaceAlt,
    overflow: "hidden",
  },
  goalValue: {
    width: 52,
    textAlign: "right",
    fontFamily: font.montserratBold,
    fontSize: 13,
    color: t.textEmphasis,
  },
  bigPercent: {
    fontFamily: font.montserratXBold,
    fontSize: 24,
    color: t.textEmphasis,
  },
  ring: { width: 88, height: 88, alignItems: "center", justifyContent: "center" },
  ringCenter: { position: "absolute", alignItems: "center", justifyContent: "center" },
  ringValue: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  planTiles: { flexDirection: "row", gap: 8 },
  planTile: {
    flex: 1,
    alignItems: "center",
    gap: 2,
    backgroundColor: t.surfaceAlt,
    borderRadius: radius.input,
    paddingVertical: 10,
  },
  planMessage: { flexDirection: "row", alignItems: "center", gap: 10 },
  splitChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  splitText: { fontFamily: font.interBold, fontSize: 11 },
});

const EFFICIENCY_TONE = {
  super: "info",
  high: "success",
  medium: "warning",
  low: "danger",
  zero: "purple",
};

const percent = (value) =>
  value === null || value === undefined ? "—" : formatPercent(value);

// Etiqueta de eficiencia: color según el nivel; sin dato, "En curso" (si el trabajo sigue) o "—"
const Efficiency = ({ value, inProgress, size = "sm" }) => {
  if (value === null || value === undefined)
    return (
      <StatusPill
        label={inProgress ? "En curso" : "—"}
        tone="gray"
        size={size}
      />
    );
  const level = efficiencyLevel(value);
  // Como en las celdas de la web: la carita del nivel junto al porcentaje (sin animaciones, son chiquitas)
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <EfficiencyFace
        level={level}
        size={size === "md" ? 30 : 24}
        animated={false}
      />
      <StatusPill
        label={percent(value)}
        tone={EFFICIENCY_TONE[level]}
        size={size}
      />
    </View>
  );
};

const Line = ({ icon, children }) => {
  const styles = useStyles(makeStyles);
  const { theme } = useTheme();
  return (
    <View style={styles.line}>
      {icon ? <Feather name={icon} size={12} color={theme.gray500} /> : null}
      {children}
    </View>
  );
};

// Carita animada solo mientras la pantalla está enfocada: sus bucles (parpadeo, chispas sin driver nativo) corren en el
// hilo de JS y, si la pantalla queda debajo en la pila, seguirían consumiendo CPU y memoria sin que nadie los vea
const BoardFace = (props) => {
  const focused = useIsFocused();
  return <EfficiencyFace {...props} animated={focused} />;
};

const Summary = ({ total, updatedAt }) => {
  const styles = useStyles(makeStyles);
  const { theme } = useTheme();
  const level =
    total.efficiency === null ? "zero" : efficiencyLevel(total.efficiency);
  const look = EFFICIENCY_LOOK[level];
  const colors = tintByKey(theme, look.tint);
  return (
    <View style={styles.summary}>
      <View style={styles.summaryTop}>
        <BoardFace level={level} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.summaryValue, { color: colors.fg }]}>
            {percent(total.efficiency)}
          </Text>
          <Text style={styles.summaryLabel}>
            Eficiencia · {efficiencyMessages[level]}
          </Text>
        </View>
      </View>
      <View style={styles.summaryStats}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>
            {formatNumber(total.produced)} / {formatNumber(total.lot)}
          </Text>
          <Text style={styles.statLabel}>
            Producido de lote · {percent(total.compliance)}
          </Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{total.references}</Text>
          <Text style={styles.statLabel}>
            {total.references === 1 ? "Referencia" : "Referencias"}
          </Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{total.people}</Text>
          <Text style={styles.statLabel}>
            {total.people === 1 ? "Persona" : "Personas"}
          </Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{formatMinutes(total.minutes)}</Text>
          <Text style={styles.statLabel}>Tiempo trabajado</Text>
        </View>
      </View>
      {updatedAt ? (
        <Text style={styles.updated}>Actualizado {clockOf(updatedAt)}</Text>
      ) : null}
    </View>
  );
};

const SPLIT_TINTS = ["blue", "green", "orange", "purple", "teal", "pink"];

// Un registro que cruza varias horas: ficha "1/2" con el mismo color en todas sus filas
const SplitChip = ({ row }) => {
  const styles = useStyles(makeStyles);
  const { theme } = useTheme();
  if (row.tone === null || row.tone === undefined) return null;
  const colors = tintByKey(theme, SPLIT_TINTS[row.tone % SPLIT_TINTS.length]);
  return (
    <View style={[styles.splitChip, { backgroundColor: colors.bg }]}>
      <Feather name="layers" size={11} color={colors.fg} />
      <Text style={[styles.splitText, { color: colors.fg }]}>
        {row.part}/{row.parts}
      </Text>
    </View>
  );
};

// Meta del turno: unidades por hora × horas del turno, con la marca de lo que deberían llevar a esta hora
const GoalCard = ({ goal, final }) => {
  const styles = useStyles(makeStyles);
  const { theme } = useTheme();
  const top = Math.max(goal.total, goal.produced, 1);
  const reached =
    goal.total > 0
      ? Math.round((goal.produced / goal.total) * 1000) / 10
      : null;
  const pace = goal.produced - goal.expected;
  const live = !goal.finished;
  const amber = tintByKey(theme, "amber").fg;
  const resultColor = live
    ? final
      ? reached >= 100
        ? theme.success
        : amber
      : pace >= 0
        ? theme.success
        : theme.danger
    : reached >= 100
      ? theme.success
      : reached >= 90
        ? amber
        : theme.danger;
  const message = live
    ? final
      ? reached >= 100
        ? "¡Ya cumplimos la meta del turno!"
        : `Faltan ${formatNumber(goal.total - goal.produced)} unidades para la meta del turno`
      : pace >= 0
        ? `Vamos ${formatNumber(pace)} por encima ${goal.programmed ? "de lo programado" : "del ritmo"}`
        : `Vamos ${formatNumber(-pace)} por debajo ${goal.programmed ? "de lo programado" : "del ritmo"}`
    : reached >= 100
      ? `¡Superamos la meta! +${formatNumber(goal.produced - goal.total)} unidades`
      : reached >= 90
        ? `¡Casi! Faltaron ${formatNumber(goal.total - goal.produced)} unidades`
        : `Faltaron ${formatNumber(goal.total - goal.produced)} unidades para la meta`;
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>META DEL TURNO</Text>
          <Text style={styles.cardSub}>
            {goal.programmed
              ? "según la programación"
              : `${formatNumber(goal.hour)} por hora`}
          </Text>
        </View>
        <StatusPill
          label={live ? "En curso" : "Terminado"}
          tone={live ? "info" : "gray"}
        />
      </View>
      <View style={styles.goalRow}>
        <Text style={styles.goalLabel}>Meta</Text>
        <View style={styles.goalTrack}>
          <View
            style={[
              styles.goalBar,
              {
                width: `${(goal.total / top) * 100}%`,
                backgroundColor: theme.navy,
              },
            ]}
          />
          {live && !final ? (
            <View
              style={[
                styles.goalNow,
                { left: `${(goal.expected / top) * 100}%` },
              ]}
            />
          ) : null}
        </View>
        <Text style={styles.goalValue}>{formatNumber(goal.total)}</Text>
      </View>
      <View style={styles.goalRow}>
        <Text style={styles.goalLabel}>Resultado</Text>
        <View style={styles.goalTrack}>
          <View
            style={[
              styles.goalBar,
              {
                width: `${(goal.produced / top) * 100}%`,
                backgroundColor: resultColor,
              },
            ]}
          />
        </View>
        <Text style={styles.goalValue}>{formatNumber(goal.produced)}</Text>
      </View>
      <Text style={styles.cardSub}>
        {message}
        {live && !final
          ? ` · a esta hora deberíamos llevar ${formatNumber(goal.expected)}`
          : ""}
      </Text>
    </View>
  );
};

const PLAN_SEGMENTS = [
  {
    key: "complete",
    label: "Completas",
    tone: "success",
    icon: "check-circle",
  },
  { key: "partial", label: "Parciales", tone: "warning", icon: "clock" },
  { key: "unworked", label: "Sin trabajar", tone: "danger", icon: "x-circle" },
];

// Cumplimiento de lo programado: las referencias que Gestión de Producción programó para el día y cuántas se
// trabajaron completas, parciales o nada (planCompliance de la web)
const planColor = (theme, key) =>
  key === "complete"
    ? theme.success
    : key === "partial"
      ? tintByKey(theme, "amber").fg
      : theme.gray400;

const RING = 2 * Math.PI * 52;

// Anillo con lo programado: completas, parciales y sin trabajar (PlanRing de la web); al centro, completas/total
const PlanRing = ({ plan }) => {
  const styles = useStyles(makeStyles);
  const { theme } = useTheme();
  const segments = PLAN_SEGMENTS.filter(
    (segment) => plan[segment.key] > 0,
  ).map((segment, index, list) => ({
    key: segment.key,
    length: (plan[segment.key] / plan.total) * RING,
    offset: list
      .slice(0, index)
      .reduce((sum, item) => sum + (plan[item.key] / plan.total) * RING, 0),
  }));
  return (
    <View style={styles.ring}>
      <Svg width={88} height={88} viewBox="0 0 120 120">
        <Circle
          cx="60"
          cy="60"
          r="52"
          stroke={theme.border}
          strokeWidth="12"
          fill="none"
        />
        {segments.map((segment) => (
          <Circle
            key={segment.key}
            cx="60"
            cy="60"
            r="52"
            stroke={planColor(theme, segment.key)}
            strokeWidth="12"
            fill="none"
            strokeDasharray={`${segment.length} ${RING - segment.length}`}
            strokeDashoffset={-segment.offset}
            rotation="-90"
            origin="60, 60"
          />
        ))}
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={styles.ringValue}>
          {plan.complete}/{plan.total}
        </Text>
      </View>
    </View>
  );
};

// "Además se trabajaron N referencias no programadas" (UnplannedNote de la web): al tocarlo despliega cuáles
const UnplannedNote = ({ references }) => {
  const styles = useStyles(makeStyles);
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  if (!references.length) return null;
  return (
    <View style={styles.row}>
      <PressableScale
        style={styles.rowHead}
        onPress={() => setOpen((current) => !current)}
        accessibilityRole="button"
        accessibilityLabel="Referencias no programadas"
      >
        <Feather name="shuffle" size={16} color={theme.textMuted} />
        <Text style={[styles.lineText, { flex: 1 }]}>
          Además se {references.length === 1 ? "trabajó" : "trabajaron"}{" "}
          {references.length}{" "}
          {references.length === 1
            ? "referencia no programada"
            : "referencias no programadas"}
        </Text>
        <Feather
          name={open ? "chevron-up" : "chevron-down"}
          size={16}
          color={theme.gray500}
        />
      </PressableScale>
      {open
        ? references.map((item) => (
            <Line key={item.id} icon="tag">
              <Text style={styles.lineText}>{item.reference}</Text>
            </Line>
          ))
        : null}
    </View>
  );
};

const ComplianceCards = ({ shift }) => {
  const styles = useStyles(makeStyles);
  const { theme } = useTheme();
  if (
    !(shift.productivity_details ?? []).some(
      (detail) => detail.settings?.scanned_at,
    )
  )
    return null;
  const plan = buildCompliance(shift);
  const day = shift.date === today() ? "hoy" : "ese día";
  const missing = plan.total - plan.complete;
  const level =
    plan.complete === plan.total
      ? "high"
      : plan.complete === 0
        ? "low"
        : "medium";
  // Mismos textos de la web: el estado bajo el titular y el globo del muñeco (aquí junto a la carita)
  const missingText =
    missing === 1 ? "Faltó 1 referencia" : `Faltaron ${missing} referencias`;
  const status =
    plan.complete === plan.total
      ? plan.total === 1
        ? "Terminaron la referencia programada"
        : `Terminaron las ${plan.total}: todo lo programado`
      : plan.complete === 0
        ? plan.total === 1
          ? "No se terminó la referencia programada"
          : `No se terminó ninguna de las ${plan.total}`
        : `Terminaron ${plan.complete} de ${plan.total}: ${
            plan.complete * 2 === plan.total
              ? "la mitad"
              : plan.complete * 2 > plan.total
                ? "más de la mitad"
                : "menos de la mitad"
          }`;
  const message =
    plan.complete === plan.total
      ? "¡Cumplimos todo!"
      : plan.complete === 0
        ? "No terminamos ninguna"
        : plan.complete * 2 >= plan.total
          ? `¡Vamos bien! ${missingText}`
          : missingText;
  return (
    <View>
      <SectionTitle
        title="Cumplimiento de lo programado"
        subtitle="Referencias de Gestión de Producción"
      />
      {plan.total === 0 ? (
        <EmptyState
          icon="calendar"
          title="Sin referencias programadas"
          text={`Gestión de Producción no programó referencias para ${day}.`}
          compact
        />
      ) : null}
      {plan.total === 0 && plan.unplanned.length ? (
        <View style={[styles.card, { marginTop: 10 }]}>
          <UnplannedNote references={plan.unplanned} />
        </View>
      ) : null}
      {plan.total === 0 ? null : (
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <PlanRing plan={plan} />
            <View style={{ flex: 1 }}>
              <Text style={styles.bigPercent}>
                {plan.complete}/{plan.total} completas
              </Text>
              <Text style={styles.cardSub}>
                Gestión de Producción programó {plan.total}{" "}
                {plan.total === 1 ? "referencia" : "referencias"} para {day}
              </Text>
              <Text style={styles.cardSub}>{status}</Text>
            </View>
          </View>
          <View style={styles.planTiles}>
            {PLAN_SEGMENTS.map((segment) => (
              <View
                key={segment.key}
                style={[styles.planTile, !plan[segment.key] && { opacity: 0.5 }]}
              >
                <Feather
                  name={segment.icon}
                  size={20}
                  color={planColor(theme, segment.key)}
                />
                <Text style={styles.statValue}>{plan[segment.key]}</Text>
                <Text style={styles.statLabel}>{segment.label}</Text>
              </View>
            ))}
          </View>
          {PLAN_SEGMENTS.map((segment) => {
            const references = plan.references.filter(
              (item) => item.status === segment.key,
            );
            if (!references.length) return null;
            return (
              <View key={segment.key} style={styles.row}>
                <View style={styles.rowHead}>
                  <Text style={styles.rowTitle}>{segment.label}</Text>
                  <StatusPill
                    label={String(plan[segment.key])}
                    tone={segment.tone}
                  />
                </View>
                {references.map((item) => (
                  <Line key={item.id} icon={segment.icon}>
                    <Text style={styles.lineText}>{item.reference}</Text>
                  </Line>
                ))}
              </View>
            );
          })}
          <UnplannedNote references={plan.unplanned} />
          <View style={styles.planMessage}>
            <BoardFace level={level} size={40} />
            <Text style={[styles.cardSub, { flex: 1 }]}>{message}</Text>
            {level === "high" ? (
              <Feather name="award" size={22} color={theme.success} />
            ) : null}
          </View>
        </View>
      )}
    </View>
  );
};

// Lo producido contra la meta (de la hora, del registro o del puesto): barra verde al cumplirla, ámbar cerca y roja lejos
const HourGoal = ({ label, item, units = false }) => {
  const styles = useStyles(makeStyles);
  const { theme } = useTheme();
  const color =
    item.goalCompliance >= 100
      ? theme.success
      : item.goalCompliance >= 85
        ? tintByKey(theme, "amber").fg
        : theme.danger;
  return (
    <View style={styles.hourGoal}>
      <View style={styles.hourGoalHead}>
        <Text style={styles.lineText}>{label}</Text>
        <Text style={styles.produced}>
          {formatNumber(
            item.shown ?? Math.round(item.goalUnits ?? item.units),
          )}{" "}
          de{" "}
          {formatNumber(Math.round(item.goal))}
          {units ? "" : ` · ${percent(item.goalCompliance)}`}
        </Text>
      </View>
      <View style={styles.hourGoalTrack}>
        <View
          style={[
            styles.goalBar,
            {
              width: `${Math.min(item.goalCompliance ?? 0, 100)}%`,
              backgroundColor: color,
            },
          ]}
        />
      </View>
    </View>
  );
};

const HourCard = ({ hour, current, rowGoals }) => {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.card, current && styles.cardCurrent]}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>
            {clockOf(hour.from)} – {clockOf(hour.to)}
          </Text>
          <Text style={styles.cardSub}>
            {hour.rows.length}{" "}
            {hour.rows.length === 1 ? "registro" : "registros"} · {hour.people}{" "}
            {hour.people === 1 ? "persona" : "personas"}
          </Text>
        </View>
        {current ? <StatusPill label="Ahora" tone="info" /> : null}
      </View>
      {hour.rest ? (
        <Line icon="coffee">
          <Text style={styles.lineText}>
            Descanso {clockOf(hour.rest.from)} – {clockOf(hour.rest.to)} ·{" "}
            {formatMinutes((hour.rest.to - hour.rest.from) / 60000)}
          </Text>
        </Line>
      ) : null}
      {hour.rows.map((row) => (
        <View key={`${hour.from}-${row.record.id}`} style={styles.row}>
          <View style={styles.rowHead}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {row.record.workstation}
            </Text>
            <Efficiency
              value={row.efficiency}
              inProgress={row.record.inProgress}
            />
          </View>
          <Line icon="tag">
            <Text style={styles.lineText}>{row.record.reference}</Text>
            <SplitChip row={row} />
            <Text style={styles.dot}>·</Text>
            <Text style={styles.lineText}>{row.record.garment}</Text>
          </Line>
          <Line icon="clock">
            <Text style={styles.lineText}>
              {clockOf(row.from)} – {clockOf(row.to)} (
              {formatMinutes(row.clock)})
            </Text>
            <Text style={styles.dot}>·</Text>
            <Text style={styles.lineText}>
              {row.record.people}{" "}
              {row.record.people === 1 ? "persona" : "personas"}
            </Text>
            <Text style={styles.dot}>·</Text>
            <Text style={styles.lineText}>
              Lote {formatNumber(row.record.lot)}
            </Text>
          </Line>
          {row.stops.length ? (
            <Line icon="pause-circle">
              <Text style={styles.lineText}>
                Tiempo en paradas:{" "}
                {formatMinutes(
                  row.stops.reduce((acc, stop) => acc + stop.minutes, 0),
                )}
              </Text>
            </Line>
          ) : null}
          {row.tone !== null && row.tone !== undefined ? (
            <Line icon="layers">
              <Text style={styles.lineText}>
                Parte {row.part} de {row.parts} · {clockOf(row.record.start)} →{" "}
                {clockOf(row.record.end)} · {formatMinutes(row.record.clock)} ·{" "}
                {row.parts} horas
              </Text>
            </Line>
          ) : null}
          <Line icon="package">
            <Text style={styles.produced}>
              {formatNumber(row.shown)} producidas
            </Text>
            <Text style={styles.dot}>·</Text>
            <Text style={styles.lineText}>
              Cumplimiento {percent(row.compliance)}
            </Text>
          </Line>
          {rowGoals && row.goal ? (
            <HourGoal label="Meta por hora" item={row} units />
          ) : null}
        </View>
      ))}
      {hour.goal ? (
        <HourGoal
          label={rowGoals ? "Meta de la hora" : "Cumplimiento de la meta por hora"}
          item={hour}
          units={rowGoals}
        />
      ) : null}
      <View style={styles.footer}>
        <View style={{ flex: 1 }}>
          <Text style={styles.footerLabel}>TOTAL DE LA HORA</Text>
          <Text style={styles.cardSub}>
            {hour.stopMinutes > 0
              ? `Paradas ${formatMinutes(hour.stopMinutes)}`
              : "Sin paradas"}
          </Text>
        </View>
        <Text style={styles.footerValue}>
          {formatNumber(Math.round(hour.units))} und
        </Text>
        <Efficiency value={hour.efficiency} />
      </View>
    </View>
  );
};

const ReferenceCard = ({ row }) => {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{row.reference}</Text>
          <Text style={styles.cardSub}>{row.garment}</Text>
        </View>
        <Efficiency
          value={row.efficiency}
          inProgress={row.inProgress}
          size="md"
        />
      </View>
      <Line icon="map-pin">
        <Text style={styles.lineText}>{row.workstations.join(", ")}</Text>
      </Line>
      <Line icon="clock">
        <Text style={styles.lineText}>Inicio {clockOf(row.start)}</Text>
        <Text style={styles.dot}>·</Text>
        {row.end ? (
          <Text style={styles.lineText}>Fin {clockOf(row.end)}</Text>
        ) : (
          <StatusPill label="En curso" tone="success" />
        )}
        <Text style={styles.dot}>·</Text>
        <Text style={styles.lineText}>{formatMinutes(row.minutes)}</Text>
      </Line>
      <Line icon="users">
        <Text style={styles.lineText}>
          {row.people} {row.people === 1 ? "persona" : "personas"}
        </Text>
        <Text style={styles.dot}>·</Text>
        <Text style={styles.lineText}>Lote {formatNumber(row.lot)}</Text>
      </Line>
      <Line icon="package">
        <Text style={styles.produced}>
          {formatNumber(row.produced)} producidas
        </Text>
        <Text style={styles.dot}>·</Text>
        <Text style={styles.lineText}>
          Cumplimiento del lote {percent(row.compliance)}
        </Text>
      </Line>
    </View>
  );
};

const GarmentCard = ({ row }) => {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>{row.garment}</Text>
        <Efficiency
          value={row.efficiency}
          inProgress={row.inProgress}
          size="md"
        />
      </View>
      <Line icon="tag">
        <Text style={styles.lineText}>
          {row.references} {row.references === 1 ? "referencia" : "referencias"}
        </Text>
        <Text style={styles.dot}>·</Text>
        <Text style={styles.lineText}>
          {row.people} {row.people === 1 ? "persona" : "personas"}
        </Text>
        <Text style={styles.dot}>·</Text>
        <Text style={styles.lineText}>{formatMinutes(row.minutes)}</Text>
      </Line>
      <Line icon="package">
        <Text style={styles.produced}>
          {formatNumber(row.produced)} de {formatNumber(row.lot)}
        </Text>
        <Text style={styles.dot}>·</Text>
        <Text style={styles.lineText}>
          Cumplimiento del lote {percent(row.compliance)}
        </Text>
      </Line>
    </View>
  );
};

const TotalCard = ({ total }) => {
  const styles = useStyles(makeStyles);
  return (
    <View style={[styles.card, styles.total]}>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>TOTAL DEL TURNO</Text>
        <Efficiency
          value={total.efficiency}
          inProgress={total.inProgress}
          size="md"
        />
      </View>
      <Line icon="package">
        <Text style={styles.produced}>
          {formatNumber(total.produced)} de {formatNumber(total.lot)}
        </Text>
        <Text style={styles.dot}>·</Text>
        <Text style={styles.lineText}>
          Cumplimiento del lote {percent(total.compliance)}
        </Text>
      </Line>
      <Line icon="users">
        <Text style={styles.lineText}>
          {total.references}{" "}
          {total.references === 1 ? "referencia" : "referencias"}
        </Text>
        <Text style={styles.dot}>·</Text>
        <Text style={styles.lineText}>
          {total.people} {total.people === 1 ? "persona" : "personas"}
        </Text>
        <Text style={styles.dot}>·</Text>
        <Text style={styles.lineText}>
          {formatNumber(Math.round(total.minutes))} min trabajados
        </Text>
      </Line>
    </View>
  );
};

// Sin meta por hora del turno, la meta sale de la regla: el total de cada puesto y el del turno contra lo producido
const GoalTotals = ({ board }) => {
  const styles = useStyles(makeStyles);
  const rows = [
    ...board.workstations.map((row) => ({ ...row, label: row.workstation })),
    { ...board.goalTotal, label: "TOTAL DEL TURNO" },
  ].filter((row) => row.goal);
  if (!rows.length) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>META POR PUESTO</Text>
      {rows.map((row) => (
        <View key={row.label} style={styles.row}>
          <View style={styles.rowHead}>
            <Text style={styles.rowTitle}>{row.label}</Text>
            <Efficiency value={row.efficiency} />
          </View>
          <Line icon="pause-circle">
            <Text style={styles.lineText}>
              {row.stopMinutes > 0
                ? `Paradas ${formatMinutes(row.stopMinutes)}`
                : "Sin paradas"}
            </Text>
            <Text style={styles.dot}>·</Text>
            <Text style={styles.lineText}>
              {formatNumber(Math.round(row.units))} producidas
            </Text>
          </Line>
          <HourGoal label="Meta" item={row} />
        </View>
      ))}
    </View>
  );
};

const ShiftBoard = ({ shift, process, updatedAt }) => {
  const [now, setNow] = useState(() => Date.now());
  const [tab, setTab] = useState("general");
  const focused = useIsFocused();

  // El reloj avanza cada minuto para que los trabajos en curso sumen tiempo aunque no llegue una respuesta nueva. Solo
  // corre con la pantalla enfocada (al volver a ella sigue desde el minuto siguiente)
  useEffect(() => {
    if (!focused) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [focused]);

  const moment = Math.max(now, updatedAt ?? 0);
  const tabs = useMemo(() => subprocessTabs(shift, process), [shift, process]);
  const active = tabs.find((item) => item.key === tab) ?? tabs[0];
  const board = useMemo(
    () =>
      buildDashboard(
        { ...shift, productivity_details: active.details },
        process,
        new Date(moment),
      ),
    [shift, active, process, moment],
  );
  const hours = board.hourly.filter((hour) => hour.rows.length > 0 || hour.rest);
  // Cadena (Corte): la meta es lo entregado al final del turno (sin marca de ritmo) y por referencia suma lo entregado
  const chain = programsChain(process);
  // Sin meta por hora, la meta sale de lo programado en el turno (no en cadena), como la web
  const goal =
    board.goal ?? (chain ? null : programmedGoal(shift, new Date(moment)));

  return (
    <View style={{ gap: 14 }}>
      {tabs.length > 1 ? (
        <FilterChips
          options={tabs.map((item) => ({
            value: item.key,
            label: item.name,
            count: item.count,
          }))}
          value={active.key}
          onChange={setTab}
        />
      ) : null}

      <Summary total={board.total} updatedAt={updatedAt} />

      {active.key === "general" && goal ? (
        <GoalCard
          key={`${shift.id}-${goal.total}`}
          goal={goal}
          final={chain}
        />
      ) : null}

      {active.key === "general" ? <ComplianceCards shift={shift} /> : null}

      {board.empty ? (
        <EmptyState
          icon="layout"
          title="Aún no hay trabajos iniciados"
          text="Cuando un puesto escanee el QR y empiece a trabajar, aparecerá aquí hora a hora."
          compact
        />
      ) : (
        <>
          <View>
            <SectionTitle
              title="Hora a hora"
              subtitle="Cada puesto en las franjas que trabajó"
            />
            {hours.map((hour) => (
              <HourCard
                key={hour.from}
                hour={hour}
                current={moment >= hour.from && moment < hour.to}
                rowGoals={board.rowGoals}
              />
            ))}
            {board.rowGoals ? <GoalTotals board={board} /> : null}
          </View>

          <View>
            <SectionTitle
              title="Por referencia"
              subtitle={
                chain
                  ? "Lo entregado al final de la cadena"
                  : "Producido del paso que menos lleva"
              }
            />
            {board.references.map((row) => (
              <ReferenceCard key={row.reference} row={row} />
            ))}
            <TotalCard total={board.total} />
          </View>

          <View>
            <SectionTitle title="Por tipo de prenda" />
            {board.garments.map((row) => (
              <GarmentCard key={row.garment} row={row} />
            ))}
          </View>
        </>
      )}
    </View>
  );
};

export default ShiftBoard;
