import { useEffect, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import ErrorState from '../../components/ErrorState'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import PageCard from '../../components/PageCard'
import { DateField, InputField, SelectField, SwitchField } from '../../components/forms'
import TechnicalSheetsService from '../../services/technicalSheets.service'
import PickerSheet from '../collectionManagement/PickerSheet'
import useTechnicalSheetData from './useTechnicalSheetData'
import DetailTree from './SheetDetailTree'
import SheetInfoCard from './SheetInfoCard'
import { SheetPhotoField } from './SheetPhotos'
import {
  DEFAULT_STATUS,
  PHOTO_SUBTYPE_ID,
  PHOTO_TYPE_ID,
  buildDetails,
  buildPayload,
  fieldMessages,
  headerOptions,
  keyOf,
  locateErrors,
  pendingRemovals,
  renamePhoto,
  statusTone,
  syncAutomaticDetails,
} from './sheetModel'
import { NAV_SPACE } from '../../theme/layout'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'

/**
 * Editor de la ficha técnica para tres pantallas: crear (`create`), editar (`edit`) y editar un proceso (`process`).
 * Como en la web, cada guardado manda la ficha completa (encabezado, fotos, todos los detalles e insumos); la vista de
 * proceso solo muestra el proceso elegido. Las tablas van como tarjetas (sin scroll horizontal).
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 150 + NAV_SPACE },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  centerText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  row: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: t.border },
  rowLabel: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  rowValue: { fontFamily: font.montserrat, fontSize: 14, color: t.textEmphasis, marginTop: 2 },
  supply: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: t.border },
  supplyTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  supplyValue: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, marginTop: 2 },
  message: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 4 },
  section: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis, marginTop: 16, marginBottom: 8 },
})

const CATALOG_FIELDS = [
  ['collection_id', 'Colección'],
  ['subgroup_id', 'Subgrupo'],
  ['garment_type_id', 'Tipo de Prenda'],
  ['wash_tone_id', 'Tono de Lavado'],
  ['color_id', 'Color'],
  ['back_type_id', 'Tipo de Trasero'],
  ['boot_type_id', 'Tipo de Bota'],
  ['yoke_type_id', 'Tipo de Cotilla'],
  ['waistband_type_id', 'Tipo de Pretina'],
  ['pattern_maker_id', 'Patronista'],
]

const fromSheet = (sheet, productId) => {
  const keys = [
    'code', 'date', 'collection_id', 'subgroup_id', 'garment_type_id', 'wash_tone_id', 'color_id', 'back_type_id',
    'boot_type_id', 'yoke_type_id', 'waistband_type_id', 'measure_of_waistband', 'physical_sample',
    'number_of_buttons', 'pattern_maker_id', 'observation', 'description', 'status',
  ]
  const form = { product_id: productId }
  keys.forEach((key) => {
    form[key] = sheet[key] ?? null
  })
  form.physical_sample = !!sheet.physical_sample
  return form
}

/** Borrador inicial de la ficha (también lo usa la pantalla principal para cambiar el estado) */
export const buildInitial = (data, productId, options) => {
  const sheet = data.sheet
  const form = sheet ? fromSheet(sheet, productId) : { product_id: productId, status: DEFAULT_STATUS, physical_sample: false }
  const { details, dinamicValues, staticValues } = buildDetails(data.processes, sheet?.technical_sheet_details ?? [], { ...options, washToneId: form.wash_tone_id })
  const supplies = {}
  ;(sheet?.supplies ?? []).forEach((supply) => {
    const typeId = supply.supply_type?.[0]?.id
    if (typeId) supplies[typeId] = supply
  })
  return { form, details, dinamicValues, staticValues, supplies, removedDetails: [], photoD: null, photoT: null, previewD: null, previewT: null }
}

const SheetEditor = ({ productId, mode, processId = null }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const { can } = useAuth()
  const data = useTechnicalSheetData(productId)
  // Borrador que cambia el usuario; hasta que se toca algo, es el estado inicial calculado con los datos cargados
  const [draftState, setDraftState] = useState(null)
  // Subprocesos automáticos: tras cada cambio entran o salen de la ficha según los demás marcados y el tono de lavado (como la
  // web; no en la edición de un proceso)
  const settle = (state) => {
    if (mode === 'process') return state
    const savedKeys = new Set((data.sheet?.technical_sheet_details ?? []).map((item) => keyOf(item.model_type, item.model_id)))
    return syncAutomaticDetails(state, data.processes, state.form.wash_tone_id, { savedKeys })
  }
  const initial = useMemo(
    () =>
      !data.loading && !data.error && data.product
        ? settle(buildInitial(data, data.product.id, { autoAdd: mode !== 'process' }))
        : null,
    // El borrador solo se arma al cargar; no debe rehacerse en cada render (data es un objeto nuevo cada vez)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.loading, data.error, data.product],
  )
  const draft = draftState ?? initial
  const [errors, setErrors] = useState({})
  const [attributes, setAttributes] = useState({})
  const [saving, setSaving] = useState(false)
  const [picker, setPicker] = useState(null)

  const canEdit = mode === 'create' ? can('technical_sheets.store') : can('technical_sheets.update')
  // Un producto dado de baja no se edita (la web deshabilita sus acciones)
  const editable = canEdit && !data.product?.deleted_at

  const processName = useMemo(
    () => data.processes.find((process) => String(process.id) === String(processId))?.name ?? '',
    [data.processes, processId],
  )
  usePageAction(
    mode === 'create' ? 'Crear Ficha Técnica' : mode === 'process' ? `Editar Proceso ${processName}`.trim() : 'Editar Ficha Técnica',
  )

  // Catálogos de los selectdinamic sin dependencia (las tablas los necesitan al abrir)
  useEffect(() => {
    if (!draft) return
    const seen = new Set()
    Object.values(draft.details).forEach((detail) => {
      ;['dinamic', 'static'].forEach((type) => {
        const table = detail.settings?.[type]
        const fields = type === 'dinamic' ? table?.body ?? [] : (table?.body ?? []).flat()
        fields.forEach((field) => {
          if (field.type === 'selectdinamic' && !field.param && !seen.has(field.model)) {
            seen.add(field.model)
            data.requestCatalog(field.model)
          }
        })
      })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.details])

  const patch = (fn) => setDraftState((prev) => settle(fn(prev ?? initial)))

  const setForm = (field, value) => patch((state) => ({ ...state, form: { ...state.form, [field]: value } }))

  if (data.loading && !draft) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }
  if (data.error && !draft) {
    return (
      <ErrorState error={data.error} onRetry={data.reload} />
    )
  }
  if (!draft || !data.product) return null

  const product = data.product
  const options = headerOptions(data.catalogs)
  const isProcess = mode === 'process'
  const isCreate = mode === 'create'
  const showStructure = !isCreate
  const sheet = data.sheet
  const readOnly = !editable

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: isCreate ? 'Crear Ficha Técnica' : 'Editar Ficha Técnica',
      message: isCreate
        ? 'Se guardará la información de la ficha técnica del producto en el sistema.'
        : 'Se guardará la información actualizada de la ficha técnica del producto en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: isCreate ? 'Si, crear' : 'Si, actualizar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    setErrors({})
    setAttributes({})
    const payload = buildPayload({
      form: draft.form,
      details: draft.details,
      dinamicValues: draft.dinamicValues,
      staticValues: draft.staticValues,
      supplies: draft.supplies,
      // removed_details solo viaja al editar la ficha completa (Edit.js de la web)
      removedDetails: mode === 'edit' ? draft.removedDetails ?? [] : undefined,
      photoD: draft.photoD ?? (isCreate ? undefined : { photo_type_id: PHOTO_TYPE_ID, photo_subtype_id: PHOTO_SUBTYPE_ID }),
      photoT: draft.photoT ?? (isCreate ? undefined : { photo_type_id: PHOTO_TYPE_ID, photo_subtype_id: PHOTO_SUBTYPE_ID }),
    })
    try {
      const response = isCreate
        ? await TechnicalSheetsService.store(payload)
        : await TechnicalSheetsService.update(sheet.id, payload)
      toast.success(response?.message ?? 'Ficha técnica guardada')
      router.back()
    } catch (error) {
      setErrors(locateErrors(error?.errors, data.processes))
      setAttributes(error?.attributes ?? {})
      toast.error(error?.message ?? 'Revisa los campos marcados')
    } finally {
      setSaving(false)
    }
  }

  const pickPhoto = (which, asset) => {
    const suffix = which === 'D' ? 'D' : 'T'
    const value = {
      file: renamePhoto(asset.file, product.code ?? '', suffix),
      photo_type_id: PHOTO_TYPE_ID,
      photo_subtype_id: PHOTO_SUBTYPE_ID,
    }
    patch((state) => ({
      ...state,
      ...(which === 'D' ? { photoD: value, previewD: asset.uri } : { photoT: value, previewT: asset.uri }),
    }))
  }

  // "Quitar imagen cargada": vuelve a la foto guardada de la ficha (se deja de enviar archivo nuevo)
  const revertPhoto = (which) =>
    patch((state) => ({ ...state, ...(which === 'D' ? { photoD: null, previewD: null } : { photoT: null, previewT: null }) }))

  const supplyTypes = data.catalogs.supplyTypes ?? []
  const supplyPicker = picker?.kind === 'supply' ? supplyTypes.find((type) => type.id === picker.typeId) : null

  const fieldError = (field) => fieldMessages(errors, field)
  const textField = (field, label, props = {}) => (
    <InputField
      deferred
      label={label}
      required
      errors={fieldError(field)}
      value={draft.form[field] === null || draft.form[field] === undefined ? '' : String(draft.form[field])}
      onChangeText={(value) => setForm(field, value)}
      editable={!readOnly}
      {...props}
    />
  )
  const selectField = (field, label) => (
    <SelectField
      label={label}
      required
      errors={fieldError(field)}
      value={draft.form[field] ?? null}
      options={options[field] ?? []}
      onChange={(value) => setForm(field, value)}
      placeholder="Seleccione..."
    />
  )

  return (
    <FormScreen>
      <FormScroll contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <PageCard title="Producto">
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Referencia</Text>
            <Text style={styles.rowValue}>{product.code || '-'}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Marca · Grupo</Text>
            <Text style={styles.rowValue}>
              {[product.trademark?.name, product.trademark?.group?.[0]?.name].filter(Boolean).join(' · ') || '-'}
            </Text>
          </View>
          <View style={[styles.row, { borderBottomWidth: 0 }]}>
            <Text style={styles.rowLabel}>Categoría · Subcategoría</Text>
            <Text style={styles.rowValue}>
              {[product.subcategory?.category?.[0]?.name, product.subcategory?.name].filter(Boolean).join(' · ') || '-'}
            </Text>
          </View>
        </PageCard>

        {isProcess ? (
          <>
            <PageCard title={`Proceso ${processName}`}>
              <Text style={styles.rowLabel}>
                Las tablas de este proceso se editan abajo. Guardar envía la ficha completa, como en la web.
              </Text>
            </PageCard>
            <SheetInfoCard sheet={sheet} title="Datos de la ficha" />
          </>
        ) : (
          <>
            <PageCard title="Ficha Técnica">
              {textField('code', 'Código')}
              <DateField label="Fecha" required errors={fieldError('date')} value={draft.form.date} onChange={(value) => setForm('date', value)} />
              {CATALOG_FIELDS.map(([field, label]) => (
                <View key={field}>{selectField(field, label)}</View>
              ))}
              {!isProcess ? (
                <SelectField
                  label="Estado"
                  required
                  errors={fieldError('status')}
                  value={draft.form.status ?? null}
                  options={data.sheetStatuses.map((item) => ({ value: item, label: item }))}
                  onChange={(value) => setForm('status', value)}
                  tone={statusTone}
                  placeholder="Seleccione..."
                />
              ) : null}
              {textField('measure_of_waistband', 'Medida de Pretina', { keyboardType: 'number-pad' })}
              {textField('number_of_buttons', 'N° de Botones', { keyboardType: 'number-pad' })}
              <SwitchField
                label="¿Muestra física?"
                value={!!draft.form.physical_sample}
                onValueChange={(value) => !readOnly && setForm('physical_sample', value)}
                errors={fieldError('physical_sample')}
              />
              <InputField
                deferred
                label="Observación"
                upper
                errors={fieldError('observation')}
                value={draft.form.observation ?? ''}
                onChangeText={(value) => setForm('observation', value)}
                multiline
                textAlignVertical="top"
                style={{ minHeight: 70 }}
                editable={!readOnly}
              />
              <InputField
                deferred
                label="Descripción"
                errors={fieldError('description')}
                value={draft.form.description ?? ''}
                onChangeText={(value) => setForm('description', value)}
                multiline
                textAlignVertical="top"
                style={{ minHeight: 70 }}
                editable={!readOnly}
              />
            </PageCard>

            <PageCard title="Fotos">
              <SheetPhotoField
                label="Foto Delantera"
                required
                errors={fieldError('photo_d.file')}
                uri={draft.previewD ?? sheet?.photo_d?.path ?? null}
                savedUri={sheet?.photo_d?.path ?? null}
                hasNew={!!draft.photoD}
                disabled={readOnly}
                onPick={(asset) => pickPhoto('D', asset)}
                onRevert={() => revertPhoto('D')}
              />
              <SheetPhotoField
                label="Foto Trasera"
                required
                errors={fieldError('photo_t.file')}
                uri={draft.previewT ?? sheet?.photo_t?.path ?? null}
                savedUri={sheet?.photo_t?.path ?? null}
                hasNew={!!draft.photoT}
                disabled={readOnly}
                onPick={(asset) => pickPhoto('T', asset)}
                onRevert={() => revertPhoto('T')}
              />
            </PageCard>

            <PageCard title="Tipos de Insumos">
              <Text style={styles.rowLabel}>Elija el insumo de cada tipo que requiere la ficha técnica.</Text>
              {supplyTypes.map((type) => {
                const chosen = draft.supplies[type.id]
                const hasError = fieldMessages(errors, `supply.${type.id}`).length > 0
                return (
                  <Pressable
                    key={type.id}
                    disabled={readOnly}
                    onPress={() => setPicker({ kind: 'supply', typeId: type.id })}
                    style={styles.supply}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.supplyTitle}>{type.name}</Text>
                      <Text style={styles.supplyValue}>{type.description || ''}</Text>
                      <Text style={[styles.supplyValue, { color: theme.textEmphasis }]}>
                        {chosen ? `${chosen.name} - ${chosen.description}` : 'Seleccione...'}
                      </Text>
                      {hasError ? <Text style={styles.message}>{fieldMessages(errors, `supply.${type.id}`).join(' ')}</Text> : null}
                    </View>
                    <Feather name="chevron-right" size={18} color={theme.gray500} />
                  </Pressable>
                )
              })}
            </PageCard>
          </>
        )}

        <Text style={styles.section}>Procesos</Text>
        <DetailTree
          processes={data.processes}
          onlyProcessId={isProcess ? processId : null}
          ctx={{
            draft,
            patch,
            errors,
            // Al corregir una celda su error desaparece (ya se resolvió); se recalcula al guardar de nuevo
            clearErrors: (...keys) =>
              setErrors((current) => (keys.some((key) => key in current) ? Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key))) : current)),
            models: data.models,
            catalogsData: data.catalogsData,
            typologies: data.typologies,
            detailStatuses: data.detailStatuses,
            canEdit: editable,
            showStructure,
            // La ficha completa bloquea las tablas de un proceso "Pendiente" y oculta las tablas sin estructura; la
            // edición de un proceso (TechnicalSheetDetailProcess.js) no
            lockPending: !isProcess,
            hideEmptyTables: !isProcess,
            ensureDependent: data.ensureDependent,
            // "Retirar de la ficha": en crear y editar la ficha completa, no en la edición de un proceso (como la web);
            // solo al editar se acumulan los retiros para el backend
            allowRemove: !isProcess,
            trackRemoved: mode === 'edit',
            removedDetails: mode === 'edit' ? pendingRemovals(draft.removedDetails, draft.details) : [],
          }}
        />
        {errors && Object.keys(errors).length > 0 ? (
          <>
            <Text style={styles.message}>Hay campos con errores. Revisa las tablas y el encabezado marcados.</Text>
            {Object.entries(errors).map(([key, messages]) => (
              <Text key={key} style={styles.message}>
                {attributes[key] ?? key}: {[].concat(messages).join(' ')}
              </Text>
            ))}
          </>
        ) : null}
      </FormScroll>

      {editable ? (
        <FormFooter style={styles.footer}>
          <Button title="Guardar" variant="save" icon="save" loading={saving} disabled={saving} onPress={save} />
        </FormFooter>
      ) : null}

      {supplyPicker ? (
        <PickerSheet
          visible
          onClose={() => setPicker(null)}
          title={`Insumo: ${supplyPicker.name}`}
          subtitle={supplyPicker.description}
          options={(supplyPicker.supplies ?? []).map((supply) => ({ id: supply.id, name: `${supply.name} - ${supply.description}`, data: supply }))}
          empty="No hay insumos de este tipo"
          onSelect={(option) => {
            patch((state) => ({ ...state, supplies: { ...state.supplies, [supplyPicker.id]: option.data } }))
            setPicker(null)
          }}
        />
      ) : null}
    </FormScreen>
  )
}

export default SheetEditor
