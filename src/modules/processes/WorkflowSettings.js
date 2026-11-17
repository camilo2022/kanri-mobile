import { useCallback, useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import Spinner from "../../components/Spinner";
import { useRouter } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import { useAuth } from "../../context/AuthContext";
import { useConfirm } from "../../context/ConfirmContext";
import { useToast } from "../../context/ToastContext";
import { usePageAction } from "../../context/ChromeContext";
import { useStyles, useTheme } from "../../theme/ThemeContext";
import { font } from "../../theme/fonts";
import { cardShadow, radius, NAV_SPACE } from "../../theme/layout";
import NotAvailable from "../../components/NotAvailable";
import StatusPill from "../../components/StatusPill";
import DynamicTableEditor from "./DynamicTableEditor";
import StaticTableEditor from "./StaticTableEditor";
import {
  FLOWS,
  LEVELS,
  MEASUREMENTS,
  TIME_MULTIPLIERS,
  UNITS_ENTRIES,
  itemIdOf,
  settingLabel,
} from "./levels";

/**
 * Configuraciones de un proceso, subproceso u operación (Settings.js de cada nivel en la web): datos del registro,
 * la línea de secuencia (before_ y after_ del resource, en los tres niveles) y el esquema de sus tablas
 * (`settings.schema.dinamic` y `settings.schema.static`).
 * El backend reemplaza todo `settings`, por eso se envía el que ya tiene el registro con el esquema modificado.
 * Requiere el permiso `<perm>settings`.
 *
 * @param {'process'|'subprocess'|'operation'} props.level
 * @param {Object} props.ids - Parámetros de la ruta: { id, sid, oid }
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  card: {
    backgroundColor: t.surface,
    borderRadius: radius.card,
    padding: 12,
    ...cardShadow,
  },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: t.infoSoft,
  },
  name: {
    fontFamily: font.montserratBold,
    fontSize: 17,
    color: t.textEmphasis,
  },
  description: {
    fontFamily: font.inter,
    fontSize: 13,
    color: t.gray600,
    marginTop: 2,
  },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 },
  colorChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    minHeight: 26,
    borderRadius: radius.chip,
    backgroundColor: t.tertiaryBg,
  },
  colorDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: t.border,
  },
  colorText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontFamily: font.montserratBold,
    fontSize: 15,
    color: t.textEmphasis,
  },
  node: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: radius.input,
    padding: 12,
    backgroundColor: t.tertiaryBg,
  },
  nodeActive: { backgroundColor: t.navy },
  nodeLabel: { fontFamily: font.inter, fontSize: 11, color: t.textMuted },
  nodeName: {
    fontFamily: font.montserratBold,
    fontSize: 14,
    color: t.textEmphasis,
  },
  nodeActiveText: { color: t.onBrand },
  connector: {
    width: 2,
    height: 10,
    marginLeft: 23,
    backgroundColor: t.gray300,
  },
  loading: { alignItems: "center", paddingVertical: 48, gap: 12 },
  loadingText: {
    fontFamily: font.montserratBold,
    fontSize: 12,
    letterSpacing: 1.5,
    color: t.gray500,
  },
});

// Nodo de la línea de secuencia (fuera del componente para no recrearlo en cada render)
const Node = ({ styles, theme, label, name, active }) => (
  <View style={[styles.node, active && styles.nodeActive]}>
    <Feather
      name={active ? "map-pin" : "circle"}
      size={16}
      color={active ? theme.onBrand : theme.gray500}
    />
    <View style={{ flex: 1 }}>
      <Text style={[styles.nodeLabel, active && styles.nodeActiveText]}>
        {label}
      </Text>
      <Text style={[styles.nodeName, active && styles.nodeActiveText]}>
        {name}
      </Text>
    </View>
  </View>
);

const WorkflowSettings = ({ level, ids }) => {
  const config = LEVELS[level];
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const styles = useStyles(makeStyles);
  const { theme } = useTheme();
  const { can } = useAuth();
  const recordId = itemIdOf(level, ids);

  const [record, setRecord] = useState(null);
  const [models, setModels] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);

  usePageAction(`Configurar ${config.singular}`);

  useEffect(() => {
    let active = true;
    config.service
      .find(recordId)
      .then((response) => {
        if (!active) return;
        setRecord(response.data?.[config.itemKey] ?? null);
        setModels(response.data?.model_types ?? {});
      })
      .catch((error) => {
        if (!active) return;
        toast.error(
          error?.error?.message ??
            error?.message ??
            "No se pudo cargar el registro",
        );
        router.back();
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordId]);

  // Guarda una tabla (kind = 'dinamic' | 'static'); devuelve true si el backend la aceptó
  const saveSchema = useCallback(
    async (kind, structure) => {
      const ok = await confirm({
        icon: "question",
        title: "Actualizar estructura",
        message: "Se guardará la información de la estructura en el sistema.",
        question: "¿Deseas continuar?",
        confirmText: "Sí, guardar",
        cancelText: "Cancelar",
      });
      if (!ok) {
        toast.error("Acción cancelada");
        return false;
      }
      const current = record?.settings ?? {};
      const settings = {
        ...current,
        schema: { ...(current.schema ?? {}), [kind]: structure },
      };
      try {
        const response = await config.service.setting(record.id, { settings });
        setErrors({});
        setRecord((previous) => ({
          ...previous,
          ...(response.data?.[config.itemKey] ?? {}),
          settings,
        }));
        toast.success(response.message ?? "Guardado");
        return true;
      } catch (error) {
        if (error.errors) {
          setErrors(error.errors);
          toast.error(error.message ?? "Error de validación.");
        } else {
          toast.error(
            error?.error?.message ?? error?.message ?? "No se pudo guardar",
          );
        }
        return false;
      }
    },
    [config, confirm, record, toast],
  );

  if (!can(`${config.perm}settings`)) return <NotAvailable />;

  const schema = record?.settings?.schema ?? {};
  const flags = record?.settings ?? {};
  // Etiquetas de los settings nuevos: flujo de los hijos, medición, multiplicador de tiempo y registro de unidades
  const flow =
    config.flowKey && flags[config.flag]
      ? settingLabel(FLOWS, flags[config.flowKey])
      : null;
  const measurement = settingLabel(
    MEASUREMENTS,
    flags.productivity_measurement,
  );
  const multiplier = settingLabel(TIME_MULTIPLIERS, flags.time_multiplier);
  const unitsEntry = settingLabel(UNITS_ENTRIES, flags.units_entry);
  const before = record?.[`before_${config.listKey}`] ?? [];
  const after = record?.[`after_${config.listKey}`] ?? [];
  const lowerSingular = config.singular.toLowerCase();

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {loading || !record ? (
        <View style={styles.loading}>
          <Spinner screen>
            <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
          </Spinner>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <View style={styles.head}>
              <View style={styles.badge}>
                <Feather name={config.icon} size={20} color={theme.navyText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{record.name}</Text>
                {record.description ? (
                  <Text style={styles.description}>{record.description}</Text>
                ) : null}
              </View>
            </View>
            <View style={styles.pills}>
              {flags.in_technical_sheet ? (
                <StatusPill label="Pertenece a ficha técnica" tone="success" />
              ) : null}
              {flags.in_production_order ? (
                <StatusPill
                  label="Pertenece a orden de producción"
                  tone="info"
                />
              ) : null}
              {config.flag && flags[config.flag] ? (
                <StatusPill
                  label={
                    flow
                      ? `${config.flagLabel} · ${flow.toLowerCase()}`
                      : config.flagLabel
                  }
                  tone="gray"
                />
              ) : null}
              {flags.any_workstation ? (
                <StatusPill
                  label="Cualquier puesto trabaja la referencia"
                  tone="purple"
                />
              ) : null}
              {!flags.in_technical_sheet && !flags.in_production_order ? (
                <StatusPill label={`${config.singular} general`} tone="gray" />
              ) : null}
              {measurement ? (
                <StatusPill
                  label={`Medición: ${measurement.toLowerCase()}`}
                  tone="info"
                />
              ) : null}
              {unitsEntry ? (
                <StatusPill
                  label={`Unidades: ${unitsEntry.toLowerCase()}`}
                  tone="info"
                />
              ) : null}
              {multiplier ? (
                <StatusPill
                  label={`Tiempo × ${flags.time_multiplier === "manual" && flags.time_multiplier_label ? flags.time_multiplier_label.toLowerCase() : multiplier.toLowerCase()}`}
                  tone="warning"
                />
              ) : null}
              {flags.color ? (
                <View style={styles.colorChip}>
                  <View
                    style={[styles.colorDot, { backgroundColor: flags.color }]}
                  />
                  <Text style={styles.colorText}>
                    {String(flags.color).toUpperCase()}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          {config.schema.includes("dinamic") ? (
            <DynamicTableEditor
              data={schema.dinamic}
              models={models}
              errors={errors}
              onSave={(structure) => saveSchema("dinamic", structure)}
            />
          ) : null}
          {config.schema.includes("static") ? (
            <StaticTableEditor
              data={schema.static}
              models={models}
              errors={errors}
              onSave={(structure) => saveSchema("static", structure)}
            />
          ) : null}
        </>
      )}
    </ScrollView>
  );
};

export default WorkflowSettings;
