import { useRef, useState } from 'react'
import { Pressable, Switch, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow } from '../../theme/layout'
import StatusPill from '../../components/StatusPill'
import PickerSheet from '../collectionManagement/PickerSheet'
import ErrorNote from './ErrorNote'
import { SheetDynamicRows, SheetStaticFields } from './SheetFields'
import {
  OPERATION_MODEL,
  PROCESS_MODEL,
  SUBPROCESS_MODEL,
  applyStructure,
  availableChildren,
  changeRow,
  hasDetailErrors,
  hasStructure,
  inheritStatus,
  isApproved,
  isAutomatic,
  itemErrors,
  tableErrors,
  keyOf,
  newDetail,
  statusTone,
  structureChanged,
  typologyLabel as labelOfTypology,
  typologyOptions,
} from './sheetModel'
import Appear from '../../components/Appear'
import { useErrorReveal } from '../../components/FormScreen'

/**
 * Árbol de la ficha: cada proceso con sus tablas, y dentro sus subprocesos (con tablas) y operaciones (solo tabla
 * estática). Replica las reglas de TechnicalSheetDetailProcess.js de la web: un proceso en "Pendiente" no activa sus
 * tablas, no actualiza estructura y no agrega subprocesos; "Actualizar estructura" solo aparece si cambió el esquema.
 *
 * `draft` = { details, dinamicValues, staticValues } (lo que guarda el editor). `patch(fn)` lo cambia.
 */
// Opción del selector que deja el proceso sin tipología
const NO_TYPOLOGY = 'none'

const makeStyles = (t) => ({
  block: { borderWidth: 1, borderColor: t.border, borderRadius: 16, padding: 14, marginBottom: 14, backgroundColor: t.surface, ...cardShadow },
  blockNested: { padding: 10, borderRadius: 12, marginBottom: 10, shadowOpacity: 0, elevation: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headTags: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  title: { flexShrink: 1, fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  titleSub: { fontSize: 14 },
  titleOp: { fontSize: 13 },
  section: {
    fontFamily: font.montserratBold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: t.navyText,
    marginTop: 20,
    marginBottom: 10,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: t.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginVertical: 8 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, paddingTop: 14, borderTopWidth: 1, borderTopColor: t.border, marginBottom: 6 },
  sectionTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: t.navyText },
  plus: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.border, backgroundColor: t.surface },
  tableBlock: { marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: t.border },
  errorBadge: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: t.dangerSoft },
  tableHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  tableTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis },
  controlLabel: { maxWidth: 74, fontFamily: font.inter, fontSize: 11, lineHeight: 13, color: t.textMuted, textAlign: 'right' },
  inactive: { opacity: 0.45 },
  refresh: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.border, backgroundColor: t.surface },
  label: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: t.navyText,
    marginTop: 8,
    marginBottom: 6,
  },
  buttonText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.navyText },
  disabled: { opacity: 0.4 },
  note: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 4 },
  tag: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 4 },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 4 },
  removeX: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.danger },
})

const toList = (value) => (Array.isArray(value) ? value : Object.values(value ?? {}))

/**
 * Un bloque (proceso, subproceso u operación). Recibe los hijos ya filtrados por los detalles que existen; el
 * contenedor (DetailTree) se encarga de los cambios de estado de `draft`.
 */
const DetailBlock = ({ kind, item, modelType, detailKey, ctx, nested, hasNested = false, schemaItem, parentKey }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const confirm = useConfirm()
  const toast = useToast()
  const [open, setOpen] = useState(kind === 'process')
  const [picker, setPicker] = useState(null)
  const detail = ctx.draft.details[detailKey]
  const isProcess = kind === 'process'
  // En la ficha completa un proceso "Pendiente" no activa tablas (TechnicalSheetDetail.js); la edición de un proceso de la
  // web (TechnicalSheetDetailProcess.js) no aplica ese bloqueo
  // Lo Aprobado queda cerrado (como la web): sin editar tablas, tipología ni retirar; solo se puede cambiar su estado
  const approved = isApproved(ctx.draft.details, detailKey)
  const locked = (isProcess && detail.status === 'Pendiente' && ctx.lockPending) || approved
  const editable = ctx.canEdit
  // El backend indexa los errores de las tablas por el id del modelo (proceso, subproceso u operación), como la web
  const index = item.id
  const hasErrors = hasDetailErrors(ctx.errors, index)
  // Al fallar el guardado, la pantalla se desplaza hasta el primer puesto con errores
  const blockRef = useRef(null)
  useErrorReveal(blockRef, hasErrors ? ctx.errors : null)
  // Secuencia: el backend lo indexa por id del modelo; retiros fallidos: bajo el padre del retirado
  const ownErrors = itemErrors(ctx.errors, item.id, ctx.removedDetails ?? [], detailKey)
  const automatic = kind === 'subprocess' && isAutomatic(item)
  // Como la web: los subprocesos automáticos no se retiran; sí las operaciones. No aplica a procesos
  const canRemove = !!ctx.allowRemove && editable && !isProcess && !automatic && !approved

  const removeFromSheet = async () => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Retirar de la ficha',
      message: `Estás a punto de retirar ${item.name} de la ficha técnica.`,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, retirar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (!ok) return
    toast.success(`${isOperation ? 'Operación' : 'Subproceso'} removido${isOperation ? 'a' : ''} correctamente`)
    // Al retirar un subproceso también salen sus operaciones del borrador (el backend las quita con él)
    const keys = [detailKey, ...toList(item.operations).map((operation) => keyOf(OPERATION_MODEL, operation.id))]
    ctx.patch((state) => {
      const omit = (map) => Object.fromEntries(Object.entries(map).filter(([key]) => !keys.includes(key)))
      return {
        ...state,
        details: omit(state.details),
        dinamicValues: omit(state.dinamicValues),
        staticValues: omit(state.staticValues),
        removedDetails: ctx.trackRemoved ? [...(state.removedDetails ?? []), { model_type: modelType, model_id: Number(item.id), parent_key: parentKey }] : state.removedDetails,
      }
    })
  }
  const schema = schemaItem?.settings?.schema ?? item.settings?.schema
  const isOperation = modelType === OPERATION_MODEL
  const dinamic = detail.settings.dinamic
  const staticTable = detail.settings.static
  // La ficha completa oculta las tablas sin estructura; la edición de un proceso las muestra siempre
  const showDinamic = !ctx.hideEmptyTables || (dinamic?.body?.length ?? 0) > 0
  const showStatic = !ctx.hideEmptyTables || hasStructure(staticTable)
  // Sin tablas definidas ni hijos no hay nada que abrir: queda como un contenedor cerrado, sin flechita
  // (un encabezado vacío no cuenta como tabla: solo cuentan las que tienen campos o celdas)
  const expandable = (!isOperation && (dinamic?.body?.length ?? 0) > 0) || (staticTable?.body?.length ?? 0) > 0 || hasNested
  // Como la web: "código-nombre" de la tipología
  const typologyLabel = labelOfTypology(detail.typology?.[0])

  const updateDetail = (fn) => ctx.patch((state) => ({ ...state, details: { ...state.details, [detailKey]: fn(state.details[detailKey]) } }))

  const updateSettings = (type, changes) =>
    updateDetail((current) => ({
      ...current,
      settings: { ...current.settings, [type]: { ...current.settings[type], ...changes } },
    }))

  const setRows = (fn) =>
    ctx.patch((state) => ({
      ...state,
      dinamicValues: { ...state.dinamicValues, [detailKey]: fn(state.dinamicValues[detailKey] ?? {}) },
    }))

  const setStatic = (fn) =>
    ctx.patch((state) => ({
      ...state,
      staticValues: { ...state.staticValues, [detailKey]: fn(state.staticValues[detailKey] ?? {}) },
    }))

  const structureDiffers = (type) => structureChanged(detail.settings[type], schema?.[type] ?? {})

  const updateStructure = async (type) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Actualizar tabla',
      message: 'La estructura de la ficha técnica será actualizada según la configuración actual.',
      question: 'Advertencia: esta acción es irreversible y puede modificar o eliminar información asociada a la estructura actual. ¿Deseas continuar?',
      confirmText: 'Sí, continuar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    updateDetail((current) => applyStructure(current, type, schema))
    toast.success('Estructura actualizada')
  }

  const addRow = () => {
    ctx.clearErrors(`${errorPrefix}.dinamic.values`)
    setRows((rows) => {
      const ids = Object.values(rows).map((row) => Number(row.id))
      const id = ids.length === 0 ? 1 : Math.max(...ids) + 1
      const blank = Object.fromEntries((dinamic.body ?? []).filter((field) => field.type === 'boolean').map((field) => [field.field, false]))
      return { ...rows, [id]: { id, ...blank } }
    })
  }

  const deleteRow = async (rowId) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Eliminar Fila',
      message: 'Se eliminará la fila. La información ingresada será eliminada.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      danger: true,
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setRows((rows) => {
      const next = { ...rows }
      delete next[rowId]
      return next
    })
    toast.success('Fila eliminada correctamente')
  }

  const errorPrefix = `technical_sheet_details.${item.id}.settings`
  const changeCell = (rowId, field, value) => {
    ctx.clearErrors(`${errorPrefix}.dinamic.values.${rowId}.${field}`)
    setRows((rows) => {
      const body = dinamic.body ?? []
      return { ...rows, [rowId]: changeRow(rows[rowId], body, ctx.models, ctx.catalogsData, field, value) }
    })
  }

  const changeStatic = (field, value) => {
    ctx.clearErrors(`${errorPrefix}.static.values.${field}`)
    setStatic((values) => ({ ...values, [field]: value }))
  }

  // Título de la tabla con, en el mismo renglón, el interruptor "Recibe información" y el icono de actualizar estructura
  // (siempre visible; solo se puede pulsar si hay una versión más reciente de la estructura)
  const tableHead = (title, type, table) => {
    const switchDisabled = !editable || !hasStructure(table) || locked
    const refreshDisabled = !editable || !hasStructure(schema?.[type]) || !structureDiffers(type) || locked
    const messages = tableErrors(ctx.errors, index, type) ?? []
    return (
      <>
        <View style={styles.tableHead}>
          <Text style={styles.tableTitle}>{title}</Text>
          <ErrorNote messages={tableErrors(ctx.errors, index, type)} size={18} />
          <Text style={styles.controlLabel}>Recibe información</Text>
          <Switch
            value={!!table.insert_values}
            disabled={switchDisabled}
            onValueChange={(value) => updateSettings(type, { insert_values: value })}
            trackColor={{ true: theme.navyText, false: theme.gray300 }}
            thumbColor="#fff"
            activeThumbColor="#fff"
          />
          {ctx.showStructure ? (
            <Pressable onPress={() => updateStructure(type)} disabled={refreshDisabled} style={[styles.refresh, refreshDisabled && styles.disabled]} accessibilityLabel="Actualizar estructura">
              <Feather name="refresh-cw" size={16} color={theme.navyText} />
            </Pressable>
          ) : null}
        </View>
        {messages.length > 0 ? <Text style={styles.error}>{[].concat(messages).join(' ')}</Text> : null}
      </>
    )
  }

  // Los operaciones solo tienen tabla estática; procesos y subprocesos tienen ambas
  const hasDinamic = !isOperation

  return (
    <View ref={blockRef} collapsable={false} style={[styles.block, !isProcess && styles.blockNested]}>
      <Pressable onPress={() => expandable && setOpen((value) => !value)} disabled={!expandable} style={styles.head}>
        {expandable ? <Feather name={open ? 'chevron-down' : 'chevron-right'} size={18} color={theme.gray700} /> : null}
        <Text style={[styles.title, kind === 'subprocess' && styles.titleSub, kind === 'operation' && styles.titleOp]} numberOfLines={2}>
          {item.name}
        </Text>
        {hasErrors ? (
          // Solo avisa que hay errores dentro, junto al nombre; no se toca ni dice dónde están
          <View style={styles.errorBadge} accessibilityLabel="Hay errores">
            <Feather name="alert-circle" size={16} color={theme.danger} />
          </View>
        ) : null}
        {/* Las etiquetas van al final del mismo renglón del nombre */}
        <View style={styles.headTags}>
          {automatic ? <StatusPill label="Automático" tone="gray" dot={false} /> : null}
          {isProcess ? (
            <Pressable style={{ flexShrink: 1 }} onPress={() => editable && !approved && setPicker('typology')} disabled={!editable || approved} accessibilityLabel="Cambiar tipología">
              <StatusPill label={typologyLabel} tone="purple" dot={false} />
            </Pressable>
          ) : null}
          <Pressable onPress={() => editable && setPicker('status')} disabled={!editable}>
            <StatusPill label={detail.status} tone={statusTone(detail.status)} />
          </Pressable>
        </View>
        {canRemove ? (
          <Pressable onPress={removeFromSheet} hitSlop={8} style={styles.removeX} accessibilityLabel={`Retirar ${item.name} de la ficha`}>
            <Feather name="x" size={16} color={theme.danger} />
          </Pressable>
        ) : null}
      </Pressable>
      {ownErrors.length > 0 ? <Text style={styles.error}>{`No se puede guardar: ${ownErrors.join(' ')}`}</Text> : null}
      <Appear visible={expandable && (open || hasErrors)}>
        {hasDinamic && showDinamic ? (
          <View>
            <View style={styles.tableBlock}>
              {tableHead('Tabla dinámica', 'dinamic', dinamic)}
              <View style={!dinamic.insert_values && styles.inactive} pointerEvents={dinamic.insert_values ? 'auto' : 'none'}>
                <SheetDynamicRows
                  table={dinamic}
                  index={index}
                  rows={ctx.draft.dinamicValues[detailKey] ?? {}}
                  models={ctx.models}
                  catalogsData={ctx.catalogsData}
                  disabled={!editable || !dinamic.insert_values || locked}
                  errors={ctx.errors}
                  onChangeCell={changeCell}
                  onAddRow={addRow}
                  onDeleteRow={deleteRow}
                  ensureDependent={ctx.ensureDependent}
                />
              </View>
            </View>
          </View>
        ) : null}
        {showStatic ? (
          <View>
            <View style={styles.tableBlock}>
              {tableHead('Tabla estática', 'static', staticTable)}
              <View style={!staticTable.insert_values && styles.inactive} pointerEvents={staticTable.insert_values ? 'auto' : 'none'}>
                <SheetStaticFields
                  table={staticTable}
                  index={index}
                  values={ctx.draft.staticValues[detailKey] ?? {}}
                  models={ctx.models}
                  catalogsData={ctx.catalogsData}
                  disabled={!editable || !staticTable.insert_values || locked}
                  errors={ctx.errors}
                  onChangeCell={changeStatic}
                />
              </View>
            </View>
          </View>
        ) : null}
        {nested}
      </Appear>
      {picker === 'status' ? (
        <PickerSheet
          visible
          onClose={() => setPicker(null)}
          title="Cambiar Estado"
          subtitle="Selecciona el nuevo estado del detalle de la ficha técnica"
          options={ctx.detailStatuses.map((status) => ({ id: status, name: status }))}
          onSelect={(option) => {
            ctx.patch((state) => ({ ...state, details: inheritStatus(state.details, modelType, item, option.id) }))
            setPicker(null)
          }}
        />
      ) : null}
      {picker === 'typology' ? (
        <PickerSheet
          visible
          onClose={() => setPicker(null)}
          title="Cambiar Tipología"
          subtitle="Selecciona la nueva tipología del detalle de la ficha técnica"
          options={[...(detail.typology?.[0] ? [{ id: NO_TYPOLOGY, name: 'Quitar tipología' }] : []), ...typologyOptions(ctx.typologies, item.id).map((option) => ({ id: option.value, name: option.label }))]}
          onSelect={(option) => {
            if (option.id === NO_TYPOLOGY) {
              updateDetail((current) => ({ ...current, typology: [] }))
              toast.success('Tipología quitada')
              setPicker(null)
              return
            }
            // Se guarda la tipología con su nombre y código reales (la etiqueta del selector ya los une con "-")
            const chosen = (Array.isArray(ctx.typologies) ? ctx.typologies : Object.values(ctx.typologies ?? {})).find((item) => item.id === option.id)
            updateDetail((current) => ({
              ...current,
              typology: [chosen ? { id: chosen.id, name: chosen.name, settings: chosen.settings } : { id: option.id, name: option.name }],
            }))
            toast.success('Tipología asignada')
            setPicker(null)
          }}
        />
      ) : null}
    </View>
  )
}

/** Título de una sección (Subprocesos, Operaciones) con un "+" al final del renglón que abre la lista de lo que falta agregar */
// `blocked`: texto que explica por qué no se puede agregar (el + se ve apagado, pero al tocarlo dice la razón)
const AddChild = ({ title, pickerTitle, options, onAdd, disabled, blocked, emptyReason }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [open, setOpen] = useState(false)
  const toast = useToast()
  const off = disabled || !!blocked || options.length === 0
  const press = () => {
    if (disabled) return
    if (blocked) toast.warning(blocked)
    else if (options.length === 0) toast.warning(emptyReason)
    else setOpen(true)
  }
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Pressable onPress={press} style={[styles.plus, off && styles.disabled]} accessibilityLabel={pickerTitle}>
        <Feather name="plus" size={18} color={theme.navyText} />
      </Pressable>
      {open ? (
        <PickerSheet
          visible
          onClose={() => setOpen(false)}
          title={pickerTitle}
          options={options.map((item) => ({ id: item.id, name: item.name }))}
          empty="No hay más elementos para agregar"
          onSelect={(option) => {
            setOpen(false)
            onAdd(options.find((item) => item.id === option.id))
          }}
        />
      ) : null}
    </View>
  )
}

/**
 * Árbol completo (o solo el proceso `onlyProcessId`). Por cada proceso: sus tablas y, dentro, los subprocesos y
 * operaciones que ya tienen detalle en la ficha.
 */
const DetailTree = ({ processes, onlyProcessId, ctx }) => {
  const toast = useToast()

  // Agrega un subproceso u operación con el esquema actual; las operaciones no tienen tabla dinámica
  const addDetail = (modelType, item, schema) => {
    const key = keyOf(modelType, item.id)
    const withDinamic = modelType !== OPERATION_MODEL
    ctx.patch((state) => ({
      ...state,
      details: { ...state.details, [key]: newDetail(modelType, item.id, schema, withDinamic) },
      dinamicValues: withDinamic ? { ...state.dinamicValues, [key]: {} } : state.dinamicValues,
      staticValues: { ...state.staticValues, [key]: {} },
    }))
  }

  const selected = onlyProcessId ? processes.filter((process) => String(process.id) === String(onlyProcessId)) : processes

  return (
    <View>
      {selected.map((process) => {
        const processKey = keyOf(PROCESS_MODEL, process.id)
        if (!ctx.draft.details[processKey]) return null
        const processLocked = ctx.draft.details[processKey].status === 'Pendiente' && ctx.lockPending
        const processApproved = isApproved(ctx.draft.details, processKey)
        // Un proceso Aprobado solo muestra los subprocesos que ya tiene en la ficha (no se le agregan más)
        const showSubprocesses = toList(process.subprocesses).length > 0 && (!processApproved || toList(process.subprocesses).some((item) => ctx.draft.details[keyOf(SUBPROCESS_MODEL, item.id)]))
        const subprocesses = toList(process.subprocesses).filter((item) => ctx.draft.details[keyOf(SUBPROCESS_MODEL, item.id)])
        // Los automáticos no se ofrecen: entran solos a la ficha (como la web, solo en la ficha completa)
        const available = availableChildren(process.subprocesses, ctx.draft.details, SUBPROCESS_MODEL).filter((item) => ctx.lockPending === false || !isAutomatic(item))
        return (
          <DetailBlock
            key={processKey}
            kind="process"
            item={process}
            modelType={PROCESS_MODEL}
            detailKey={processKey}
            ctx={ctx}
            schemaItem={process}
            hasNested={showSubprocesses}
            nested={
              !showSubprocesses ? null : (
                <View>
                  <AddChild
                    title="Subprocesos"
                    pickerTitle="Agregar Subproceso"
                    options={available}
                    disabled={!ctx.canEdit}
                    blocked={processApproved ? 'Con el proceso Aprobado no se agregan subprocesos. Cambia primero su estado.' : processLocked ? 'Con el proceso en Pendiente no se agregan subprocesos. Cambia primero su estado.' : null}
                    emptyReason="No hay más subprocesos por agregar: los automáticos entran solos a la ficha y los demás ya están en ella."
                    onAdd={(subprocess) => {
                      addDetail(SUBPROCESS_MODEL, subprocess, subprocess.settings?.schema)
                      toast.success('Subproceso asociado correctamente')
                    }}
                  />
                  {subprocesses.map((subprocess) => {
                    const subKey = keyOf(SUBPROCESS_MODEL, subprocess.id)
                    const operations = toList(subprocess.operations).filter((item) => ctx.draft.details[keyOf(OPERATION_MODEL, item.id)])
                    const availableOps = availableChildren(subprocess.operations, ctx.draft.details, OPERATION_MODEL)
                    const subApproved = isApproved(ctx.draft.details, subKey)
                    const showOperations = toList(subprocess.operations).length > 0 && (!subApproved || toList(subprocess.operations).some((item) => ctx.draft.details[keyOf(OPERATION_MODEL, item.id)]))
                    return (
                      <DetailBlock
                        key={subKey}
                        kind="subprocess"
                        item={subprocess}
                        modelType={SUBPROCESS_MODEL}
                        detailKey={subKey}
                        ctx={ctx}
                        schemaItem={subprocess}
                        parentKey={processKey}
                        hasNested={showOperations}
                        nested={
                          !showOperations ? null : (
                            <View>
                              <AddChild
                                title="Operaciones"
                                pickerTitle="Agregar Operación"
                                options={availableOps}
                                disabled={!ctx.canEdit}
                                blocked={subApproved ? 'Con el subproceso Aprobado no se agregan operaciones. Cambia primero su estado.' : null}
                                emptyReason="No hay más operaciones por agregar: todas ya están en la ficha."
                                onAdd={(operation) => {
                                  addDetail(OPERATION_MODEL, operation, operation.settings?.schema)
                                  toast.success('Operación asociada correctamente')
                                }}
                              />
                              {operations.map((operation) => {
                                const opKey = keyOf(OPERATION_MODEL, operation.id)
                                return <DetailBlock key={opKey} kind="operation" item={operation} modelType={OPERATION_MODEL} detailKey={opKey} ctx={ctx} schemaItem={operation} parentKey={subKey} />
                              })}
                            </View>
                          )
                        }
                      />
                    )
                  })}
                </View>
              )
            }
          />
        )
      })}
    </View>
  )
}

export default DetailTree
