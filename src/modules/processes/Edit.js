import { useEffect, useMemo, useState } from 'react'
import { Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import { InputField, SelectField, SwitchField } from '../../components/forms'
import MultiSelectField from '../../components/MultiSelectField'
import FilterChips from '../../components/FilterChips'
import { subprocessesService, washTonesService } from '../../services/processes.service'
import ColorField from './ColorField'
import { FLOWS, LEVELS, MEASUREMENTS, SCHEDULE_UNITS, TIME_MULTIPLIERS, UNITS_ENTRIES, inheritedMeasurement, itemIdOf, parentIdOf, settingLabel } from './levels'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'
import useChangedFields from '../../hooks/useChangedFields'
import { isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'

/**
 * Editar un proceso, subproceso u operación (Edit.js de cada nivel en la web) con el patrón móvil: secciones en
 * tarjetas y un único botón "Guardar" fijo abajo. Antes de guardar pide confirmación y, si el
 * backend responde 422, muestra cada error debajo de su campo.
 *
 * Settings por nivel (Process|Subprocess|OperationStoreRequest del backend):
 * - Proceso: subprocesses + subprocess_flow, in_technical_sheet, in_production_order (+ paragraph y
 *   productivity_measurement), any_workstation, color y after_processes.
 * - Subproceso: operations + operation_flow, in_technical_sheet, in_production_order, color, productivity_measurement
 *   (si no se elige se envía la del proceso), time_multiplier (+ time_multiplier_label si es manual), units_entry y
 *   after_subprocesses (solo si el proceso tiene subprocess_flow = sequence; hermanos del mismo proceso), schedule_units
 *   (auto|typed, también en la operación) y, en secuencia, only_after_previous y next_conditions por siguiente
 *   ({ wash_tone_ids, except, returns }; los tonos salen de /wash_tones/all).
 * - Operación: igual al subproceso sin operations/operation_flow; after_operations según operation_flow del subproceso.
 *
 * @param {'process'|'subprocess'|'operation'} props.level
 * @param {Object} props.ids - Parámetros de la ruta: { id, childId, grandChildId }
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  sectionTitle: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  sectionHint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -8, marginBottom: 14 },
  toggle: { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 12 },
  toggleFirst: { borderTopWidth: 0, paddingTop: 0 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 12 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: t.tertiaryBg, borderRadius: radius.input, padding: 12 },
  noticeText: { flex: 1, fontFamily: font.inter, fontSize: 13, lineHeight: 18, color: t.gray700 },
  cond: { borderTopWidth: 1, borderTopColor: t.border, paddingTop: 12, marginTop: 4 },
  condTitle: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis, marginBottom: 8 },
  condError: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 4 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
})

const PARAGRAPHS = [{ value: 'production_place', label: 'LUGAR DE PRODUCCIÓN' }]

const initialValues = (config) => {
  const values = { name: '', description: '', color: '', after: [] }
  // Operación: subprocesos del proceso a los que sale (after_subprocesses)
  if (config.exitKey) values.exits = []
  config.toggles.forEach((toggle) => {
    values[toggle.key] = false
  })
  if (config.flowKey) values.flow = ''
  if (config.parentKey === undefined) {
    values.paragraph = ''
    values.productivity_measurement = ''
  }
  if (config.productivity) {
    values.productivity_measurement = ''
    values.time_multiplier = ''
    values.units_entry = ''
    values.time_multiplier_label = ''
    values.schedule_units = ''
  }
  if (config.parentKey === 'process_id') {
    values.only_after_previous = false
    // Condición de cada siguiente: { [id]: { tones: [], except: false, returns: false } }
    values.conds = {}
  }
  return values
}

const Section = ({ icon, title, hint, children }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.card}>
      <View style={styles.sectionHead}>
        <Feather name={icon} size={18} color={theme.red} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {hint ? <Text style={styles.sectionHint}>{hint}</Text> : null}
      {children}
    </View>
  )
}

const WorkflowEdit = ({ level, ids }) => {
  const config = LEVELS[level]
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const isProcess = level === 'process'
  const recordId = itemIdOf(level, ids)
  const parentId = parentIdOf(level, ids)

  const [values, setValues] = useState(() => initialValues(config))
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)
  // Copia de lo cargado: al guardar solo se manda lo que cambió (los siguientes solo si cambian)
  const changes = useChangedFields(values, !loading)
  // Candidatos a "siguientes": otros procesos, o los hermanos del mismo padre
  const [options, setOptions] = useState([])
  // Padre del subproceso (proceso) o de la operación (subproceso): su flujo decide si se eligen siguientes
  const [parent, setParent] = useState(null)
  // Del registro guardado se conserva el uuid del QR, que el backend borraría al reemplazar los settings
  const [uuid, setUuid] = useState(null)
  // Tonos de lavado para las condiciones de los siguientes (solo subprocesos)
  const [tones, setTones] = useState([])
  // Subprocesos del proceso (sin el padre) a los que una operación puede "abrir una línea"
  const [exitOptions, setExitOptions] = useState([])

  usePageAction(`Editar ${config.singular}`)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        let choices = []
        let found = null
        if (isProcess) {
          // Procesos que pueden ir después de este (sin per_page el backend devuelve todos)
          const response = await config.service.all({ with_trashed: false })
          choices = response.data?.[config.listKey] ?? []
        } else {
          // Padre (para su flujo y la medición heredada) y hermanos (candidatos a siguientes), como la web
          const [parentResponse, siblings] = await Promise.all([config.parentService.find(parentId), config.service.all(undefined, parentId)])
          found = parentResponse.data?.[config.parentItemKey] ?? null
          choices = siblings.data?.[config.listKey] ?? []
          if (config.parentKey === 'process_id') {
            try {
              const tonesResponse = await washTonesService.all({ with_trashed: false, per_page: 1000 })
              if (active) setTones(tonesResponse.data?.wash_tones ?? [])
            } catch {
              if (active) setTones([])
            }
          }
          if (config.exitKey) {
            // Como la web (processSubprocesses): los subprocesos del proceso, menos el subproceso padre
            try {
              const exitsResponse = await subprocessesService.all(undefined, ids.id)
              const exits = (exitsResponse.data?.subprocesses ?? []).filter((item) => String(item.id) !== String(parentId))
              if (active) setExitOptions(exits.map((item) => ({ label: item.name, value: item.id })))
            } catch {
              if (active) setExitOptions([])
            }
          }
        }
        choices = choices.filter((item) => String(item.id) !== String(recordId))

        const response = await config.service.find(recordId)
        const record = response.data?.[config.itemKey] ?? {}
        const settings = record.settings ?? {}
        const next = initialValues(config)
        next.name = record.name ?? ''
        next.description = record.description ?? ''
        next.color = settings.color ?? ''
        config.toggles.forEach((toggle) => {
          next[toggle.key] = !!(settings[toggle.key] ?? toggle.unset?.(settings))
        })
        if (config.flowKey) next.flow = settings[config.flowKey] ?? ''
        if (isProcess) {
          next.paragraph = settings.paragraph ?? ''
          next.productivity_measurement = settings.productivity_measurement ?? ''
        }
        if (config.productivity) {
          next.productivity_measurement = settings.productivity_measurement ?? ''
          next.time_multiplier = settings.time_multiplier ?? ''
          next.units_entry = settings.units_entry ?? ''
          next.time_multiplier_label = settings.time_multiplier_label ?? ''
          next.schedule_units = settings.schedule_units ?? ''
        }
        if (config.parentKey === 'process_id') {
          next.only_after_previous = !!settings.only_after_previous
          next.conds = Object.fromEntries(
            Object.entries(settings.next_conditions ?? {}).map(([id, condition]) => [id, { tones: condition?.wash_tone_ids ?? [], except: !!condition?.except, returns: !!condition?.returns }]),
          )
        }
        // El resource trae before_* y after_*: se precargan los siguientes
        const after = record[config.afterKey] ?? []
        next.after = after.map((item) => item.id)
        if (config.exitKey) next.exits = (record[config.exitKey] ?? []).map((item) => item.id)
        // Si un siguiente está inactivo no viene en la lista; se agrega para que se vea
        after.forEach((item) => {
          if (!choices.some((choice) => choice.id === item.id)) choices.push(item)
        })
        if (!active) return
        setUuid(settings.uuid ?? null)
        setValues(next)
        if (!active) return
        setParent(found)
        setOptions(choices.map((item) => ({ label: item.name, value: item.id })))
      } catch (error) {
        if (!active) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el registro')
        router.back()
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordId])

  const set = (key, value) => {
    // Al desmarcar la orden de producción, las casillas que dependen de ella vuelven a apagado
    const off = key === 'in_production_order' && !value ? Object.fromEntries(config.toggles.filter((toggle) => toggle.resetOff).map((toggle) => [toggle.key, false])) : {}
    setValues((current) => ({ ...current, ...off, [key]: value }))
    const settingKey = key === 'flow' ? config.flowKey : key
    setErrors((current) => {
      const next = { ...current, [key]: undefined, [`settings.${settingKey}`]: undefined }
      // Los errores de los siguientes llegan como after_x y after_x.N: al cambiar la lista se limpian todos
      if (key === 'after') Object.keys(next).forEach((name) => name.startsWith(config.afterKey) && (next[name] = undefined))
      if (key === 'exits' && config.exitKey) Object.keys(next).forEach((name) => name.startsWith(config.exitKey) && (next[name] = undefined))
      return next
    })
  }

  // «Cualquier puesto» y «reprocesos» solo aplican si el proceso pertenece a la orden de producción
  const visibleToggles = config.toggles.filter((toggle) => !toggle.inOrder || values.in_production_order)

  // Los siguientes solo se definen si el padre tiene a sus hijos en secuencia (ValidatesWorkflowChain del backend)
  const inSequence = isProcess || parent?.settings?.[config.parentFlow] === 'sequence'
  const inherited = useMemo(() => (config.productivity ? inheritedMeasurement(level, parent) : null), [config.productivity, level, parent])
  // Operación: el proceso del subproceso padre llega como lista (`process: [...]`); su flujo habilita los subprocesos siguientes
  const grandParent = Array.isArray(parent?.process) ? parent.process[0] : parent?.process
  const processInSequence = !!config.exitKey && grandParent?.settings?.subprocess_flow === 'sequence'

  // Cuerpo completo armado con un formulario (el actual o la copia de lo cargado, para comparar)
  // Lo de productividad y la secuencia solo se configura si el nivel pertenece a la orden de producción: el backend responde
  // 422 si llega con el interruptor apagado (ValidatesProductionOrderScope)
  const buildPayload = (form) => {
    const settings = { ...(config.fixedSettings ?? {}) }
    config.toggles.forEach((toggle) => {
      settings[toggle.key] = !!form[toggle.key] && (!toggle.inOrder || !!form.in_production_order)
    })
    // subprocess_flow / operation_flow solo viajan si el nivel tiene hijos y pertenece a la orden de producción
    if (config.flowKey && form[config.flag] && form.in_production_order) settings[config.flowKey] = form.flow
    settings.color = form.color || null
    if (uuid) settings.uuid = uuid
    const payload = { name: form.name, description: form.description, settings }
    // Al editar ya no se manda process_id / subprocess_id: el registro conserva su padre
    if (isProcess && form.in_production_order) {
      settings.paragraph = form.paragraph
      settings.productivity_measurement = form.productivity_measurement
    }
    if (config.productivity) {
      const inOrder = !!form.in_production_order
      // Sin elegir, se envía la heredada (igual que la web); el backend acepta null
      settings.productivity_measurement = inOrder ? form.productivity_measurement || inherited || null : null
      settings.time_multiplier = (inOrder && form.time_multiplier) || null
      settings.units_entry = (inOrder && form.units_entry) || null
      settings.schedule_units = (inOrder && form.schedule_units) || null
      if (inOrder && form.time_multiplier === 'manual') settings.time_multiplier_label = form.time_multiplier_label
    }
    if (config.parentKey === 'process_id' && inSequence && form.in_production_order) {
      settings.only_after_previous = !!form.only_after_previous
      // Solo los siguientes con tonos o con "regresa" llevan condición (como la web)
      settings.next_conditions = Object.fromEntries(
        form.after
          .map((id) => [id, form.conds[id] ?? { tones: [], except: false, returns: false }])
          .filter(([, cond]) => cond.tones.length || cond.returns)
          .map(([id, cond]) => [
            id,
            {
              ...(cond.tones.length > 0 && { wash_tone_ids: cond.tones, ...(cond.except && { except: true }) }),
              ...(cond.returns && { returns: true }),
            },
          ]),
      )
    }
    payload[config.afterKey] = inSequence && (isProcess || form.in_production_order) ? form.after : []
    // Solo si el proceso trabaja sus subprocesos en secuencia (como la web)
    if (config.exitKey) payload[config.exitKey] = processInSequence && form.in_production_order ? form.exits : []
    return payload
  }

  const save = async () => {
    const payload = changes(values, buildPayload)
    if (isEmpty(payload)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    // Fuera de la orden de producción no puede quedar ninguna cadena guardada: se manda vacía aunque no se haya tocado
    if (!isProcess && !values.in_production_order) {
      payload[config.afterKey] = []
      if (config.exitKey) payload[config.exitKey] = []
    }
    const lower = config.singular.toLowerCase()
    const ok = await confirm({
      icon: 'question',
      title: `Editar ${config.singular}`,
      message: `Se guardará la nueva información ${config.article === 'el' ? 'del' : 'de la'} ${lower} en el sistema.`,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, actualizar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      const response = await config.service.update(recordId, payload)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        setSaving(false)
        toast.info(noChangesMessage(error))
        return
      }
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo guardar')
      }
      setSaving(false)
    }
  }

  // after_processes, after_processes.0, after_processes.1… → "Elemento N. mensaje"
  const afterErrors = useMemo(
    () =>
      Object.keys(errors)
        .filter((key) => (key === config.afterKey || key.startsWith(`${config.afterKey}.`)) && errors[key])
        .flatMap((key) => [].concat(errors[key]).map((message) => (key.includes('.') ? `Elemento ${Number(key.split('.')[1]) + 1}. ${message}` : message))),
    [errors, config.afterKey],
  )
  const exitErrors = useMemo(
    () =>
      config.exitKey
        ? Object.keys(errors)
            .filter((key) => (key === config.exitKey || key.startsWith(`${config.exitKey}.`)) && errors[key])
            .flatMap((key) => [].concat(errors[key]).map((message) => (key.includes('.') ? `Elemento ${Number(key.split('.')[1]) + 1}. ${message}` : message)))
        : [],
    [errors, config.exitKey],
  )

  const setCond = (id, patch) =>
    setValues((current) => ({ ...current, conds: { ...current.conds, [id]: { tones: [], except: false, returns: false, ...current.conds[id], ...patch } } }))
  const toneOptions = useMemo(() => tones.map((tone) => ({ label: tone.name, value: tone.id })), [tones])
  const optionName = (id) => options.find((option) => option.value === id)?.label ?? `#${id}`

  const inheritedLabel = inherited ? settingLabel(MEASUREMENTS, inherited) : null

  return (
    <FormScreen dirty={dirty && !saving}>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loading}>
            <Spinner screen>
              <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <>
            <Section icon="info" title="Información">
              <InputField icon="type" label="Nombre" required upper value={values.name} onChangeText={(text) => set('name', text)} errors={errors.name} placeholder="Nombre" />
              <InputField
                icon="align-left"
                label="Descripción"
                required
                upper
                value={values.description}
                onChangeText={(text) => set('description', text)}
                errors={errors.description}
                placeholder="Descripción"
                multiline
              />
              <ColorField value={values.color} onChange={(next) => set('color', next)} errors={errors['settings.color']} />
            </Section>

            <Section icon="toggle-right" title="Opciones">
              {visibleToggles.map((toggle, index) => (
                <View key={toggle.key} style={[styles.toggle, index === 0 && styles.toggleFirst]}>
                  <SwitchField icon={toggle.icon} label={toggle.label} value={values[toggle.key]} onValueChange={(next) => set(toggle.key, next)} errors={errors[`settings.${toggle.key}`]} />
                  <Text style={styles.hint}>{toggle.hint}</Text>
                  {toggle.key === config.flag && values[config.flag] && values.in_production_order ? (
                    <SelectField
                      icon="git-branch"
                      label={config.flowLabel}
                      required
                      value={values.flow || null}
                      onChange={(next) => set('flow', next)}
                      options={FLOWS}
                      errors={errors[`settings.${config.flowKey}`]}
                      placeholder="Seleccione una opción"
                    />
                  ) : null}
                </View>
              ))}
            </Section>

            {isProcess && values.in_production_order ? (
              <Section icon="clipboard" title="Orden de producción" hint="Cómo participa el proceso en la orden de producción">
                <SelectField
                  icon="map-pin"
                  label="¿A qué apartado pertenece?"
                  value={values.paragraph || null}
                  onChange={(next) => set('paragraph', next)}
                  options={PARAGRAPHS}
                  errors={errors['settings.paragraph']}
                  placeholder="Seleccione una opción"
                  clearable
                />
                <SelectField
                  icon="bar-chart-2"
                  label="¿Cómo se mide la productividad?"
                  required
                  value={values.productivity_measurement || null}
                  onChange={(next) => set('productivity_measurement', next)}
                  options={MEASUREMENTS}
                  errors={errors['settings.productivity_measurement']}
                  placeholder="Seleccione una opción"
                />
              </Section>
            ) : null}

            {config.productivity && values.in_production_order ? (
              <Section icon="activity" title="Productividad" hint={`Cómo se registra el trabajo en este puesto. Sin elegir, se usa lo del ${config.parentLabel.toLowerCase()}`}>
                <SelectField
                  icon="bar-chart-2"
                  label="¿Cómo se mide la productividad?"
                  value={values.productivity_measurement || null}
                  onChange={(next) => set('productivity_measurement', next)}
                  options={MEASUREMENTS}
                  errors={errors['settings.productivity_measurement']}
                  placeholder={inheritedLabel ? `Heredada: ${inheritedLabel}` : 'Seleccione una opción'}
                  clearable
                />
                <SelectField
                  icon="plus-square"
                  label="¿Cómo registra las unidades?"
                  value={values.units_entry || null}
                  onChange={(next) => set('units_entry', next)}
                  options={UNITS_ENTRIES}
                  errors={errors['settings.units_entry']}
                  placeholder="Seleccione una opción"
                  clearable
                />
                <SelectField
                  icon="clock"
                  label="¿Por qué se multiplica el tiempo de la regla?"
                  value={values.time_multiplier || null}
                  onChange={(next) => set('time_multiplier', next)}
                  options={TIME_MULTIPLIERS}
                  errors={errors['settings.time_multiplier']}
                  placeholder="Seleccione una opción"
                  clearable
                />
                <SelectField
                  icon="layers"
                  label="Por unidades, ¿cómo se ponen las unidades al programar?"
                  value={values.schedule_units || null}
                  onChange={(next) => set('schedule_units', next)}
                  options={SCHEDULE_UNITS}
                  errors={errors['settings.schedule_units']}
                  placeholder="Seleccione una opción"
                  clearable
                />
                {values.time_multiplier === 'manual' ? (
                  <InputField
                    icon="tag"
                    label="¿Qué cantidad se digita?"
                    required
                    upper
                    value={values.time_multiplier_label}
                    onChangeText={(text) => set('time_multiplier_label', text)}
                    errors={errors['settings.time_multiplier_label']}
                    placeholder="Ej: N° DE BOLSILLOS"
                    maxLength={40}
                  />
                ) : null}
              </Section>
            ) : null}

            {isProcess || values.in_production_order ? (
            <Section icon="git-commit" title="Secuencia" hint={isProcess ? 'Procesos que continúan después de este' : `${config.title} del mismo ${config.parentLabel.toLowerCase()} que continúan después`}>
              {inSequence ? (
                <>
                  <MultiSelectField icon="arrow-right" label={config.afterLabel} value={values.after} onChange={(next) => set('after', next)} options={options} errors={afterErrors} />
                  {config.parentKey === 'process_id' ? (
                    <>
                      <SwitchField
                        icon="git-branch"
                        label="¿Solo si el lote hace el subproceso anterior?"
                        value={values.only_after_previous}
                        onValueChange={(next) => set('only_after_previous', next)}
                        errors={errors['settings.only_after_previous']}
                      />
                      <Text style={styles.hint}>Por ejemplo, centrifugado 2 solo si el lote hizo lavado 2</Text>
                      {values.after.map((id) => {
                        const cond = values.conds[id] ?? { tones: [], except: false, returns: false }
                        return (
                          <View key={id} style={styles.cond}>
                            <Text style={styles.condTitle}>→ {optionName(id)}</Text>
                            <FilterChips
                              options={[
                                { value: false, label: 'Solo estos tonos' },
                                { value: true, label: 'Todos menos estos' },
                              ]}
                              value={cond.except}
                              onChange={(next) => setCond(id, { except: next })}
                            />
                            <View style={{ height: 10 }} />
                            <MultiSelectField icon="droplet" label="Tonos (vacío = todos los tonos)" value={cond.tones} onChange={(next) => setCond(id, { tones: next })} options={toneOptions} />
                            <SwitchField icon="corner-up-left" label="Regresa (vuelve a pasar)" value={cond.returns} onValueChange={(next) => setCond(id, { returns: next })} />
                          </View>
                        )
                      })}
                      {errors['settings.next_conditions'] ? <Text style={styles.condError}>{[].concat(errors['settings.next_conditions']).join(' ')}</Text> : null}
                    </>
                  ) : null}
                </>
              ) : (
                <View style={styles.notice}>
                  <Feather name="info" size={16} color={theme.gray500} />
                  <Text style={styles.noticeText}>
                    {parent?.name ?? config.parentLabel} trabaja sus {config.title.toLowerCase()} en paralelo: no se definen siguientes.
                  </Text>
                </View>
              )}
              {config.exitKey ? (
                processInSequence ? (
                  <MultiSelectField
                    icon="git-branch"
                    label="Siguientes subprocesos (abre una línea)"
                    value={values.exits}
                    onChange={(next) => set('exits', next)}
                    options={exitOptions}
                    errors={exitErrors}
                    placeholder="Ninguno: va en el lugar de su subproceso"
                  />
                ) : (
                  <View style={[styles.notice, { marginTop: 10 }]}>
                    <Feather name="info" size={16} color={theme.gray500} />
                    <Text style={styles.noticeText}>{grandParent?.name ?? 'El proceso'} trabaja sus subprocesos en paralelo: la operación no abre otra línea.</Text>
                  </View>
                )
              ) : null}
            </Section>
            ) : null}
          </>
        )}
      </FormScroll>
      {loading ? null : (
        <FormFooter style={styles.footer}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </FormFooter>
      )}
    </FormScreen>
  )
}

export default WorkflowEdit
