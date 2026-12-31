import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import FormScreen, { FormFooter, FormScroll } from "../../components/FormScreen";
import { useAuth } from "../../context/AuthContext";
import { useConfirm } from "../../context/ConfirmContext";
import { useToast } from "../../context/ToastContext";
import { usePageAction } from "../../context/ChromeContext";
import ProductivityService from "../../services/productivity.service";
import { useStyles, useTheme } from "../../theme/ThemeContext";
import { font } from "../../theme/fonts";
import { cardShadow, NAV_SPACE, radius } from "../../theme/layout";
import Button from "../../components/Button";
import EmptyState from "../../components/EmptyState";
import IconBadge from "../../components/IconBadge";
import MultiSelectField from "../../components/MultiSelectField";
import PageCard from "../../components/PageCard";
import PressableScale from "../../components/PressableScale";
import Reveal from "../../components/Reveal";
import Spinner from "../../components/Spinner";
import StatusPill from "../../components/StatusPill";
import ScheduleEmployeesSheet from "./ScheduleEmployeesSheet";
import { formatNumber, formatTime, shiftTone } from "./format";
import { shiftStatus } from "./shiftModel";
import {
  errorMessage,
  formatClock,
  formatHours,
  referenceLabel,
  toDate,
} from "./scheduleModel";

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE, gap: 0 },
  center: { alignItems: "center", paddingVertical: 48, gap: 12 },
  centerText: {
    fontFamily: font.montserratBold,
    fontSize: 12,
    letterSpacing: 1.5,
    color: t.gray500,
  },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: t.surface,
    borderRadius: radius.lg,
    padding: 16,
    marginBottom: 16,
    ...cardShadow,
  },
  summaryBody: { flex: 1, gap: 2 },
  summaryTitle: {
    fontFamily: font.montserratBold,
    fontSize: 16,
    color: t.textEmphasis,
  },
  summaryText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: t.infoSoft,
    borderRadius: radius.card,
    padding: 12,
    marginBottom: 16,
  },
  noticeText: {
    flex: 1,
    fontFamily: font.inter,
    fontSize: 13,
    color: t.text,
    lineHeight: 19,
  },
  calculating: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: t.infoSoft,
    borderRadius: radius.card,
    padding: 12,
    marginBottom: 16,
  },
  order: {
    fontFamily: font.inter,
    fontSize: 12,
    color: t.textMuted,
    lineHeight: 18,
    marginBottom: 12,
  },
  item: {
    backgroundColor: t.surfaceAlt,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: t.border,
    padding: 14,
    marginBottom: 12,
    gap: 12,
  },
  itemError: { borderColor: t.danger },
  itemHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  itemTitle: {
    flex: 1,
    fontFamily: font.montserratBold,
    fontSize: 15,
    color: t.textEmphasis,
  },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: {
    flexGrow: 1,
    flexBasis: "30%",
    backgroundColor: t.surface,
    borderRadius: radius.sm,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 2,
  },
  statLabel: {
    fontFamily: font.poppinsSemi,
    fontSize: 10,
    letterSpacing: 0.6,
    color: t.textMuted,
  },
  statValue: {
    fontFamily: font.montserratBold,
    fontSize: 14,
    color: t.textEmphasis,
  },
  statDanger: { color: t.danger },
  statHint: { fontFamily: font.inter, fontSize: 11, color: t.danger },
  calcError: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: t.dangerSoft,
    borderRadius: radius.sm,
    padding: 10,
  },
  calcErrorText: {
    flex: 1,
    fontFamily: font.inter,
    fontSize: 12,
    color: t.dangerDark,
    lineHeight: 17,
  },
  people: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: t.infoSoft,
  },
  personBorrowed: { backgroundColor: t.tints.purple.bg },
  personText: { fontFamily: font.interSemi, fontSize: 12, color: t.text },
  personFrom: {
    fontFamily: font.inter,
    fontSize: 11,
    color: t.tints.purple.fg,
  },
  actions: { flexDirection: "row", gap: 10 },
  remove: { borderRadius: 22 },
  errorText: {
    fontFamily: font.inter,
    fontSize: 12,
    color: t.danger,
    lineHeight: 17,
  },
  empty: {
    fontFamily: font.inter,
    fontSize: 13,
    color: t.textMuted,
    marginBottom: 12,
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    gap: 12,
    backgroundColor: t.surface,
    borderTopWidth: 1,
    borderTopColor: t.border,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
});

const EDITABLE = ["Por iniciar", "En curso"];

const keyOf = (item) => `${item.model_type}:${item.model_id}`;

const capitalize = (text) =>
  text ? text.charAt(0).toUpperCase() + text.slice(1) : text;

// Un lote por cada referencia programada, en el orden en que entra a Corte, con los puestos que se le quitaron
// (desde el primero quitado no sigue a los siguientes) y los empleados de los puestos que todavía no se inician. Si el lote
// se cerró incompleto (settings.lot_complete false) solo cuentan los registros de la vuelta nueva, posteriores a ese cierre
const lotsOf = (list, stations) =>
  [...list]
    .sort(
      (a, b) =>
        toDate(a.settings?.scheduled?.start) -
        toDate(b.settings?.scheduled?.start),
    )
    .reduce(
      (ids, row) =>
        ids.includes(row.production_order_id)
          ? ids
          : [...ids, row.production_order_id],
      [],
    )
    .map((lotId) => {
      const all = list.filter((row) => row.production_order_id === lotId);
      const closed = Math.max(
        0,
        ...all
          .filter((row) => row.end && row.settings?.lot_complete === false)
          .map((row) => row.id),
      );
      const own = all.filter((row) => row.id > closed);
      if (!own.length)
        return {
          id: lotId,
          removed: stations.slice(0, 1).map(keyOf),
          employees: {},
        };
      const positions = own.map((row) =>
        stations.findIndex((station) => keyOf(station) === keyOf(row)),
      );
      const last = Math.max(...positions);
      return {
        id: lotId,
        removed: stations
          .filter((station, position) => position > last)
          .slice(0, 1)
          .map(keyOf),
        employees: Object.fromEntries(
          own
            .filter((row) => !row.settings?.scanned_at)
            .map((row) => [
              keyOf(row),
              row.employees.map((employee) => employee.id),
            ]),
        ),
      };
    });

const payloadOf = (list) =>
  list.map((lot) => ({
    id: lot.id,
    removed: lot.removed,
    employees: lot.employees,
  }));

/**
 * Programación en cadena del primer proceso, Corte (ChainSchedule.js de la web). En vez de elegir hora y puesto fila por
 * fila, quien programa elige las referencias en el orden en que entran a Corte y el grupo de personas de cada puesto;
 * el servidor calcula las horas (cada lote entra a un puesto cuando lo soltó el anterior y el puesto quedó libre) y
 * responde la vista previa `{ rows, errors }`, que se pide sola cada vez que algo cambia (con un respiro de 250 ms).
 * Lo que ya se inició en la estación no se mueve. «Guardar» reemplaza la programación sin iniciar del turno.
 *
 * @param {string} id - Turno (productivity.id)
 * @param {Object} shift - Turno de GET /productivity/find (con `model`, el proceso)
 * @param {string} [processName]
 */
const ChainSchedule = ({ id, shift, processName }) => {
  const styles = useStyles(makeStyles);
  const { theme } = useTheme();
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();

  const [lots, setLots] = useState(null);
  const [saved, setSaved] = useState("[]");
  const [details, setDetails] = useState([]);
  const [options, setOptions] = useState(null);
  const [available, setAvailable] = useState([]);
  const [referencesError, setReferencesError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [staffing, setStaffing] = useState(null);
  const [calculating, setCalculating] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const request = useRef(0);

  usePageAction("Programación del Turno");

  // Hora actual para el estado del turno (cada 30 s)
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const status = shiftStatus(shift, now);
  const editable =
    EDITABLE.includes(status) &&
    !shift.deleted_at &&
    can("productivity.productivity_details.store");
  const workstations = options?.workstations ?? [];
  const shiftEnd = toDate(`${shift.date} ${shift.end_time}`);

  // Filas guardadas y, si se puede programar, los puestos de la cadena con sus empleados y los ocupados en otros turnos
  const load = async () => {
    try {
      const [logs, opts] = await Promise.all([
        ProductivityService.workLogs(id),
        can("productivity.productivity_details.store")
          ? ProductivityService.scheduleOptions(id)
          : Promise.resolve(null),
      ]);
      const list = logs.data?.productivity_details ?? [];
      const stations = opts?.data?.workstations ?? [];
      const next = lotsOf(list, stations);
      setDetails(list);
      setOptions(opts?.data ?? null);
      setLots(next);
      setSaved(JSON.stringify(next));
      if (editable && stations[0]) {
        setReferencesError(null);
        ProductivityService.scheduleReferences(
          shift.model_id,
          stations[0].model_type,
          stations[0].model_id,
          null,
          true,
        )
          .then((response) =>
            setAvailable(
              (response.data?.production_orders ?? []).map((order) => ({
                value: order.id,
                label: referenceLabel(order),
                planned_date: order.planned_date,
              })),
            ),
          )
          .catch((error) => {
            setAvailable([]);
            setReferencesError(
              errorMessage(error, "No se pudieron consultar las referencias."),
            );
          });
      }
    } catch (error) {
      setLots([]);
      toast.error(errorMessage(error, "No se pudo consultar la programación"));
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shift.id]);

  // Vista previa: el servidor acomoda las horas con lo que hay en pantalla (sin guardar)
  useEffect(() => {
    if (!lots || !editable) return undefined;
    request.current += 1;
    const current = request.current;
    setCalculating(JSON.stringify(lots) !== saved);
    const timer = setTimeout(async () => {
      try {
        const response = await ProductivityService.scheduleChain(id, {
          preview: true,
          production_orders: payloadOf(lots),
        });
        if (current === request.current) setPreview(response.data);
      } catch (error) {
        if (current === request.current)
          setPreview({ rows: [], errors: error?.errors ?? {} });
      } finally {
        if (current === request.current) setCalculating(false);
      }
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lots, editable]);

  const savedRows = details
    .map((row) => ({
      index: (lots ?? []).findIndex(
        (lot) => lot.id === row.production_order_id,
      ),
      production_order: row.production_order,
      model_type: row.model_type,
      model_id: row.model_id,
      name: row.model?.name,
      start: row.settings?.scheduled?.start ?? row.start,
      end: row.settings?.scheduled?.end ?? row.end,
      minutes: row.settings?.scheduled?.minutes,
      units: row.settings?.scheduled?.units,
      employees: (row.employees ?? []).map((employee) => employee.id),
      people: (row.employees ?? []).map((employee) => ({
        id: employee.id,
        name:
          [employee.person?.names, employee.person?.last_names]
            .filter(Boolean)
            .join(" ") || `#${employee.id}`,
      })),
      started: !!row.settings?.scanned_at,
      finished: !!row.end,
    }))
    .sort(
      (a, b) =>
        a.index - b.index ||
        workstations.findIndex((station) => keyOf(station) === keyOf(a)) -
          workstations.findIndex((station) => keyOf(station) === keyOf(b)),
    );

  // Con cambios sin guardar se ve la vista previa del servidor; sin cambios, lo guardado. Los puestos que se quitaron
  // (`removed`) vienen aparte para poder volver a programarlos.
  const dirty = JSON.stringify(lots) !== saved;
  const rows = !editable
    ? savedRows
    : dirty
      ? (preview?.rows ?? []).filter((row) => !row.removed)
      : savedRows;
  const removedRows = (preview?.rows ?? []).filter((row) => row.removed);
  const errors = preview?.errors ?? {};
  const lotError = (index) =>
    index === null || index === undefined
      ? []
      : [errors[`production_orders.${index}`]].flat().filter(Boolean);
  const startedLot = (lotId) =>
    rows.some((row) => row.production_order?.id === lotId && row.started);
  const rowKey = (row) => `${row.index}|${keyOf(row)}`;

  const labelOf = (lotId) =>
    referenceLabel(
      rows.find((row) => row.production_order?.id === lotId)?.production_order,
    ) ||
    available.find((option) => option.value === lotId)?.label ||
    `#${lotId}`;

  // Referencias en los mismos grupos de la web: «En este turno» (ya programadas pero que ya no están disponibles),
  // «Programadas» (para este día) y «Otras referencias»; las que se quitaron de un puesto salen en «Volver a programar»
  const missing = (lots ?? [])
    .filter((lot) => !available.some((option) => option.value === lot.id))
    .map((lot) => ({ value: lot.id, label: labelOf(lot.id) }));
  const referenceOptions = [
    ...missing.map((option) => ({ ...option, group: "En este turno" })),
    ...available
      .filter((option) => option.planned_date === shift.date)
      .map((option) => ({ ...option, group: "Programadas" })),
    ...available
      .filter((option) => option.planned_date !== shift.date)
      .map((option) => ({ ...option, group: "Otras referencias" })),
  ];

  const changeReferences = (ids) => {
    const removed = (lots ?? []).filter((lot) => !ids.includes(lot.id));
    if (removed.some((lot) => startedLot(lot.id))) {
      toast.error("No se puede retirar: ya se empezó a trabajar");
      return;
    }
    setLots([
      ...(lots ?? []).filter((lot) => ids.includes(lot.id)),
      ...ids
        .filter((lotId) => !(lots ?? []).some((lot) => lot.id === lotId))
        .map((lotId) => ({ id: lotId, removed: [], employees: {} })),
    ]);
  };

  // Quitar de un puesto y de los siguientes; si es el primero (y nada se inició), se quita la referencia completa
  const removeRow = (row) => {
    const position = workstations.findIndex(
      (station) => keyOf(station) === keyOf(row),
    );
    const lot = lots[row.index];
    const startedBefore = rows.some(
      (other) => other.production_order?.id === lot.id && other.started,
    );
    if (position === 0 && !startedBefore) {
      setLots(lots.filter((item) => item.id !== lot.id));
      return;
    }
    setLots(
      lots.map((item, index) =>
        index === row.index
          ? { ...item, removed: [...item.removed, keyOf(row)] }
          : item,
      ),
    );
  };

  // Volver a programar un puesto quitado: la cadena se corta en el puesto siguiente
  const restoreRow = (row) => {
    const next =
      workstations[
        workstations.findIndex((station) => keyOf(station) === keyOf(row)) + 1
      ];
    setLots(
      lots.map((item, index) =>
        index === row.index
          ? { ...item, removed: next ? [keyOf(next)] : [] }
          : item,
      ),
    );
  };

  // Por qué una persona no está libre en el horario de la fila: otro puesto de esta programación u otro turno
  const busyLabel = (row, employeeId, list = rows) => {
    const start = toDate(row.start);
    if (!start) return null;
    const end = toDate(row.end) ?? new Date(start.getTime() + 60000);
    const crossed = list.find((other) => {
      const otherStart = toDate(other.start);
      // Un trabajo ya terminado no ocupa a nadie
      if (!otherStart || other.finished || rowKey(other) === rowKey(row))
        return false;
      const otherEnd =
        toDate(other.end) ?? new Date(otherStart.getTime() + 60000);
      return (
        other.production_order?.id !== row.production_order?.id &&
        other.employees.includes(employeeId) &&
        otherStart < end &&
        start < otherEnd
      );
    });
    if (crossed) {
      const station = workstations.find(
        (item) => keyOf(item) === keyOf(crossed),
      );
      const where = `ocupado en ${station?.name ?? "otro puesto"} (${referenceLabel(crossed.production_order)})`;
      return crossed.end
        ? `${where} de ${formatClock(toDate(crossed.start))} a ${formatClock(toDate(crossed.end))}`
        : `${where} desde ${formatClock(toDate(crossed.start))}`;
    }
    const elsewhere = (options?.busy ?? []).find(
      (other) =>
        other.employees.includes(employeeId) &&
        toDate(other.start) < end &&
        start < toDate(other.end),
    );
    return elsewhere
      ? `ocupado en ${elsewhere.name} de ${formatClock(toDate(elsewhere.start))} a ${formatClock(toDate(elsewhere.end))}`
      : null;
  };

  const staffingContext = staffing
    ? (() => {
        const module = workstations.find(
          (item) => keyOf(item) === keyOf(staffing.row),
        );
        const others = workstations.filter(
          (item) => keyOf(item) !== keyOf(staffing.row),
        );
        const withBusy = (employee) => ({
          ...employee,
          busy: capitalize(busyLabel(staffing.row, employee.id)) || null,
        });
        return {
          module: module?.name,
          reference: referenceLabel(staffing.row.production_order),
          range:
            staffing.row.start && staffing.row.end
              ? `${formatClock(toDate(staffing.row.start))} a ${formatClock(toDate(staffing.row.end))}`
              : null,
          own: (module?.employees ?? []).map(withBusy),
          others: others.flatMap((item) =>
            item.employees.map((employee) => ({
              ...employee,
              module: item.name,
            })),
          ),
          modules: others.map((item) => ({
            name: item.name,
            employees: item.employees.map(withBusy),
          })),
        };
      })()
    : null;

  const describe = (row) =>
    `${workstations.find((station) => keyOf(station) === keyOf(row))?.name ?? "Puesto"} de ${referenceLabel(row.production_order)}`;

  const toggleStaff = (employeeId) =>
    setStaffing((current) => ({
      ...current,
      notice: null,
      conflicts: Object.fromEntries(
        Object.entries(current.conflicts ?? {}).filter(
          ([key]) => Number(key) !== employeeId,
        ),
      ),
      employees: current.employees.includes(employeeId)
        ? current.employees.filter((item) => item !== employeeId)
        : [...current.employees, employeeId],
    }));

  // Aplica el grupo: antes de cerrar, el servidor revisa si hay personas ocupadas, si hay regla para esa cantidad de
  // personas y si el cambio deja mal otras filas
  const applyStaff = async () => {
    const next = lots.map((item, index) =>
      index === staffing.row.index
        ? {
            ...item,
            employees: {
              ...item.employees,
              [keyOf(staffing.row)]: staffing.employees,
            },
          }
        : item,
    );
    setBusy(true);
    try {
      const response = await ProductivityService.scheduleChain(id, {
        preview: true,
        production_orders: payloadOf(next),
      });
      const edited = (response.data?.rows ?? []).find(
        (row) => !row.started && rowKey(row) === rowKey(staffing.row),
      );
      const conflicts = edited
        ? Object.fromEntries(
            staffing.employees
              .map((employeeId) => [
                employeeId,
                capitalize(busyLabel(edited, employeeId, response.data.rows)),
              ])
              .filter(([, message]) => message),
          )
        : {};
      if (Object.keys(conflicts).length) {
        setStaffing((current) => ({
          ...current,
          conflicts,
          notice: {
            title: "Hay personas ocupadas a esa hora.",
            text: "Están marcadas en rojo: quítalas del grupo o elige a otras.",
          },
        }));
        return;
      }
      if (edited?.error) {
        const people = staffing.employees.length;
        const closest = (edited.capacities ?? []).reduce(
          (best, count) => {
            const distance = Math.abs(count - people);
            if (distance < best.distance) return { distance, counts: [count] };
            if (distance === best.distance)
              return { distance, counts: [...best.counts, count] };
            return best;
          },
          { distance: Infinity, counts: [] },
        ).counts;
        setStaffing((current) => ({
          ...current,
          notice: closest.length
            ? {
                title: "No hay regla disponible para la cantidad de personas.",
                text: `La regla más cercana es de ${closest.join(" o ")} ${closest.length === 1 && closest[0] === 1 ? "persona" : "personas"}.`,
              }
            : { title: people ? edited.error : "Elige al menos una persona." },
        }));
        return;
      }
      const before = Object.fromEntries(
        rows.filter((row) => !row.started).map((row) => [rowKey(row), row]),
      );
      // Los puestos quitados (`removed`) no tienen hora: no cuentan como filas afectadas
      const problems = (response.data?.rows ?? [])
        .filter(
          (row) =>
            !row.started && !row.removed && rowKey(row) !== rowKey(staffing.row),
        )
        .map((row) => ({ row, old: before[rowKey(row)] }))
        .filter(
          ({ row, old }) =>
            old &&
            ((row.error && row.error !== old.error && row.employees.length) ||
              (old.start && !row.start)),
        )
        .map(({ row }) =>
          row.error
            ? `${describe(row)}: ${row.error}`
            : `${describe(row)} queda sin hora.`,
        );
      if (problems.length) {
        const ok = await confirm({
          icon: "warning",
          title: "Este cambio afecta otras filas",
          message: `Si aplicas este cambio:\n${problems.map((problem) => `• ${problem}`).join("\n")}`,
          question: "¿Deseas continuar?",
          confirmText: "Aplicar igual",
          cancelText: "Cancelar",
        });
        if (!ok) return;
      }
      setLots(next);
      setStaffing(null);
    } catch (error) {
      toast.error(errorMessage(error, "No se pudo revisar el cambio"));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      await ProductivityService.scheduleChain(id, {
        production_orders: payloadOf(lots),
      });
      toast.success("Programación guardada");
      await load();
    } catch (error) {
      setPreview((current) => ({
        rows: current?.rows ?? [],
        errors: error?.errors ?? {},
      }));
      toast.error(errorMessage(error, "No se pudo guardar la programación"));
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    const ok = await confirm({
      icon: "warning",
      title: "Descartar cambios",
      message:
        "Se perderán los cambios que no has guardado en la programación.",
      question: "¿Deseas continuar?",
      confirmText: "Sí, descartar",
      cancelText: "No, seguir editando",
      danger: true,
    });
    if (ok) load();
  };

  if (
    lots === null ||
    (editable && preview === null && JSON.stringify(lots) !== saved)
  ) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CONSULTANDO LA PROGRAMACIÓN...</Text>
        </Spinner>
      </View>
    );
  }

  // Referencias que no se pudieron calcular (sin filas): se muestran en el primer puesto con su error
  const failed = lots
    .map((lot, index) => ({ lot, index }))
    .filter(
      ({ lot, index }) =>
        lotError(index).length &&
        !rows.some((row) => row.production_order?.id === lot.id),
    );
  const stations = workstations.length
    ? workstations
    : rows.reduce(
        (groups, row) =>
          groups.some((item) => keyOf(item) === keyOf(row))
            ? groups
            : [
                ...groups,
                {
                  model_type: row.model_type,
                  model_id: row.model_id,
                  name: row.name ?? "",
                  employees: [],
                },
              ],
        [],
      );
  const modules = stations
    .map((station, position) => ({
      station,
      list: [
        ...rows
          .filter((row) => keyOf(row) === keyOf(station))
          .sort((a, b) => (a.index ?? -1) - (b.index ?? -1)),
        ...(position === 0
          ? failed.map(({ lot, index }) => ({ failed: true, lot, index }))
          : []),
      ],
    }))
    .filter((module) => module.list.length);

  const stat = (label, value, danger = false, hint = null) => (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, danger && styles.statDanger]}>
        {value}
      </Text>
      {hint ? <Text style={styles.statHint}>{hint}</Text> : null}
    </View>
  );

  const peopleOf = (row) => {
    const list =
      row.people ??
      row.employees.map((employeeId) => {
        const own = stations
          .find((item) => keyOf(item) === keyOf(row))
          ?.employees.find((employee) => employee.id === employeeId);
        if (own) return { id: employeeId, name: own.name, from: null };
        const other = workstations.find((item) =>
          item.employees.some((employee) => employee.id === employeeId),
        );
        return {
          id: employeeId,
          name:
            other?.employees.find((employee) => employee.id === employeeId)
              ?.name ?? `#${employeeId}`,
          from: other?.name,
        };
      });
    if (!list.length)
      return <Text style={styles.errorText}>Sin grupo de trabajo.</Text>;
    return (
      <View style={styles.people}>
        {list.map((person) => (
          <View
            key={person.id}
            style={[styles.person, person.from && styles.personBorrowed]}
          >
            <Text style={styles.personText} numberOfLines={1}>
              {person.name}
            </Text>
            {person.from ? (
              <Text style={styles.personFrom}>
                · {String(person.from).toUpperCase()}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    );
  };

  const removeButton = (onPress, label) => (
    <PressableScale
      scaleTo={0.9}
      style={[styles.remove, busy && { opacity: 0.45 }]}
      disabled={busy}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <IconBadge icon="x" tone="danger" size={42} round />
    </PressableScale>
  );

  const failedCard = (entry, index) => (
    <Reveal key={`failed-${entry.lot.id}`} index={index}>
      <View style={[styles.item, styles.itemError]}>
        <View style={styles.itemHead}>
          <Text style={styles.itemTitle} numberOfLines={1}>
            {labelOf(entry.lot.id)}
          </Text>
        </View>
        <View style={styles.calcError}>
          <Feather
            name="alert-triangle"
            size={14}
            color={theme.dangerDark}
            style={{ marginTop: 2 }}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <Text
              style={[styles.calcErrorText, { fontFamily: font.interSemi }]}
            >
              No se puede programar
            </Text>
            {lotError(entry.index).map((message) => (
              <Text key={message} style={styles.calcErrorText}>
                {message}
              </Text>
            ))}
          </View>
        </View>
        {editable ? (
          <View style={styles.actions}>
            {removeButton(
              () => setLots(lots.filter((item) => item.id !== entry.lot.id)),
              "Quitar referencia",
            )}
          </View>
        ) : null}
      </View>
    </Reveal>
  );

  const rowCard = (row, index) => {
    const end = toDate(row.end);
    const late = !!end && end > shiftEnd;
    return (
      <Reveal key={`${keyOf(row)}-${row.production_order?.id}`} index={index}>
        <View style={[styles.item, !!row.error && styles.itemError]}>
          <View style={styles.itemHead}>
            <Text style={styles.itemTitle} numberOfLines={1}>
              {referenceLabel(row.production_order) || "—"}
            </Text>
            {row.started ? (
              <StatusPill
                label={row.finished ? "Terminado" : "En curso"}
                tone={row.finished ? "gray" : "success"}
              />
            ) : null}
          </View>
          <View style={styles.stats}>
            {stat("UNIDADES", formatNumber(row.units))}
            {stat("INICIO", row.start ? formatClock(toDate(row.start)) : "—")}
            {stat(
              "FIN",
              end ? formatClock(end) : "—",
              late,
              late ? "Fuera del turno" : null,
            )}
            {stat(
              "PERSONAS",
              String(row.employees.length),
              !row.employees.length,
            )}
            {stat("TIEMPO", row.end ? formatHours(row.minutes) : "—")}
          </View>
          {row.error ? (
            <View style={styles.calcError}>
              <Feather
                name="alert-triangle"
                size={14}
                color={theme.dangerDark}
                style={{ marginTop: 2 }}
              />
              <Text style={styles.calcErrorText}>{row.error}</Text>
            </View>
          ) : null}
          {peopleOf(row)}
          {editable && !row.started ? (
            <View style={styles.actions}>
              <Button
                title="Empleados"
                icon="users"
                variant="add"
                size="sm"
                disabled={busy}
                onPress={() => setStaffing({ row, employees: row.employees })}
                style={{ flex: 1 }}
              />
              {removeButton(
                () => removeRow(row),
                "Quitar de este puesto y los siguientes",
              )}
            </View>
          ) : null}
        </View>
      </Reveal>
    );
  };

  const title = processName ?? shift.model?.name ?? "Turno";

  return (
    <FormScreen dirty={editable && dirty && !busy}>
      <FormScroll
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.summary}>
          <IconBadge icon="calendar" tint="blue" size={48} />
          <View style={styles.summaryBody}>
            <Text style={styles.summaryTitle}>{title}</Text>
            <Text style={styles.summaryText}>
              Turno del {shift.date} · {formatTime(shift.start_time)} a{" "}
              {formatTime(shift.end_time)}
            </Text>
          </View>
          <StatusPill
            label={shift.deleted_at ? "Inactivo" : status}
            tone={shiftTone({ ...shift, status })}
          />
        </View>

        {!editable ? (
          <View style={styles.notice}>
            <Feather
              name="info"
              size={16}
              color={theme.blue}
              style={{ marginTop: 2 }}
            />
            <Text style={styles.noticeText}>
              {shift.deleted_at
                ? "El turno está desactivado: "
                : status === "Terminado"
                  ? "El turno ya terminó: "
                  : "No tienes permiso para programar: "}
              la programación solo se puede consultar.
            </Text>
          </View>
        ) : (
          <>
            <MultiSelectField
              icon="layers"
              label={`Referencias (${lots.length})`}
              options={referenceOptions}
              value={lots.map((lot) => lot.id)}
              onChange={changeReferences}
              errors={referencesError}
              placeholder="Elige las referencias de Corte"
            />
            {lots.length > 1 ? (
              <Text style={styles.order}>
                Orden de entrada a Corte:{" "}
                {lots
                  .map((lot, position) => `${position + 1}. ${labelOf(lot.id)}`)
                  .join("  ·  ")}
              </Text>
            ) : null}
            {removedRows.length ? (
              <PageCard
                title="Volver a programar"
                aside={
                  <StatusPill
                    label={String(removedRows.length)}
                    tone="warning"
                  />
                }
              >
                {removedRows.map((row) => (
                  <View key={`removed-${rowKey(row)}`} style={styles.item}>
                    <View style={styles.itemHead}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle} numberOfLines={1}>
                          {referenceLabel(row.production_order) || "—"}
                        </Text>
                        <Text style={styles.summaryText}>
                          {workstations.find(
                            (station) => keyOf(station) === keyOf(row),
                          )?.name ?? "Puesto"}
                        </Text>
                      </View>
                      <Button
                        title="Volver"
                        icon="rotate-ccw"
                        variant="add"
                        size="sm"
                        disabled={busy}
                        onPress={() => restoreRow(row)}
                      />
                    </View>
                  </View>
                ))}
              </PageCard>
            ) : null}
            {calculating ? (
              <View style={styles.calculating}>
                <Spinner size="small" />
                <Text style={styles.noticeText}>
                  Un momento, por favor. Estamos acomodando las horas de la
                  programación...
                </Text>
              </View>
            ) : null}
          </>
        )}

        {modules.length === 0 ? (
          <PageCard>
            <EmptyState
              icon="calendar"
              title="Sin programación"
              text={
                editable
                  ? "Elige las referencias que se van a trabajar, en el orden en que entran a Corte."
                  : "Aún no hay referencias programadas en este turno."
              }
              compact
            />
          </PageCard>
        ) : (
          modules.map((module) => (
            <PageCard
              key={keyOf(module.station)}
              title={module.station.name}
              aside={
                <StatusPill
                  label={`${module.list.length} ${module.list.length === 1 ? "referencia" : "referencias"}`}
                  tone="info"
                />
              }
            >
              {module.list.map((entry, index) =>
                entry.failed ? failedCard(entry, index) : rowCard(entry, index),
              )}
            </PageCard>
          ))
        )}
      </FormScroll>

      {editable && dirty ? (
        <FormFooter style={styles.footer}>
          <Button
            title="Descartar"
            variant="light"
            disabled={busy}
            onPress={discard}
            style={{ flex: 1 }}
          />
          <Button
            title="Guardar programación"
            icon="save"
            variant="save"
            loading={busy}
            disabled={busy}
            onPress={save}
            style={{ flex: 1.4 }}
          />
        </FormFooter>
      ) : null}

      <ScheduleEmployeesSheet
        staffing={staffing}
        context={staffingContext}
        onToggle={toggleStaff}
        onBorrow={(employeeId) =>
          setStaffing((current) => ({
            ...current,
            notice: null,
            employees: [...current.employees, employeeId],
          }))
        }
        onClose={() => setStaffing(null)}
        onApply={applyStaff}
        applying={busy}
        picking
      />
    </FormScreen>
  );
};

export default ChainSchedule;
