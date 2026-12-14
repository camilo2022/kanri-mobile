import { useEffect, useState } from 'react'
import FormGate, { useGateTask } from '../../../components/FormGate'
import { Text, View } from 'react-native'
import Spinner from '../../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../../context/ConfirmContext'
import { useToast } from '../../../context/ToastContext'
import { usePageAction } from '../../../context/ChromeContext'
import useOptions from '../../../hooks/useOptions'
import { suppliesService, supplyTypesService } from '../../../services/supplyTypes.service'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../../theme/layout'
import Button from '../../../components/Button'
import StatusPill from '../../../components/StatusPill'
import { DateField, FieldLabel, InputField, SelectField, SwitchField } from '../../../components/forms'
import MultiSelectField from '../../../components/MultiSelectField'
import { fileUrl } from '../../trademarks/fileUrl'
import { dataGet } from '../helpers'
import FormScreen, { FormFooter, FormScroll } from '../../../components/FormScreen'
import { useDirty } from '../../../hooks/useDiscardGuard'
import { changedFields, isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../../utils/changedFields'
import SupplyPhotoGrid from '../SupplyPhotoGrid'

/**
 * Editar un insumo (supplyTypes/supplies/Edit.js de la web) con el patrón móvil: secciones en tarjetas y un único
 * botón "Guardar" fijo abajo. Además de nombre y descripción, el formulario se arma con los
 * campos que el tipo de insumo definió en `settings.form`:
 *  - campos normales → se guardan en `values.<campo>`
 *  - selects dinámicos (`selectdinamic`) → se guardan en `class.<campo>` (un id o una lista de ids)
 *  - fotos (`photo`) → archivos en `photos.<campo>` (una o varias)
 *  - asociados (`associated`, de un campo de varios valores): por cada elemento elegido en ese campo se piden sus
 *    propios valores de un catálogo (`values.<campo>` como [{ origin_id, ids }]) o su propia foto
 *    (`photos.<campo>.<origin_id>`)
 * Se envía como multipart porque puede llevar fotos; las fotos que se quitan viajan en `deleted_files`.
 * Edición parcial: solo viajan el nombre/descripción que cambiaron, las llaves de `values` y `class` que cambiaron, las
 * fotos nuevas y `deleted_files` si hay (el backend conserva lo que no llega).
 *
 * @param {string|number} props.supplyTypeId
 * @param {string|number} props.supplyId - Insumo a editar
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.infoSoft, borderRadius: radius.input, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  sectionTitle: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  group: { marginBottom: 16 },
  photoBox: { borderWidth: 1, borderColor: t.border, borderRadius: radius.input, padding: 10, backgroundColor: t.surfaceAlt },
  photoBoxInvalid: { borderColor: t.danger },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  feedbackText: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
  assocEmpty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, padding: 12, borderRadius: radius.input, backgroundColor: t.tertiaryBg },
  assocCard: { borderWidth: 1, borderColor: t.border, borderRadius: radius.input, padding: 12, marginBottom: 10, backgroundColor: t.surface },
  assocCardInvalid: { borderColor: t.danger },
  assocHead: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 },
  assocName: { flexShrink: 1, fontFamily: font.poppinsSemi, fontSize: 14, color: t.textEmphasis },
  assocCount: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  assocLabel: { fontFamily: font.interSemi, fontSize: 12, color: t.textMuted, marginBottom: 6 },
})

// Errores de un campo: 'values.color', y para listas 'class.sizes.0'
const errorsOf = (errors, group, field) =>
  Object.keys(errors)
    .filter((key) => (key === `${group}.${field}` || key.startsWith(`${group}.${field}.`)) && errors[key])
    .flatMap((key) => [].concat(errors[key]))

const errorList = (errors) => (Array.isArray(errors) ? errors : errors ? [errors] : [])

const isPhotoField = (field) => field.type === 'photo' || (field.type === 'associated' && !field.model)
const labelOf = (field) => (field.label ? field.label.charAt(0) + field.label.slice(1).toLowerCase() : field.field)

// Entrada de `model_types` de un campo (su URL y la ruta del texto de cada opción)
const entryOf = (models, field) => {
  const key = Object.keys(models).find((item) => models[item]?.model === field.model)
  return key ? { key, ...models[key] } : null
}

// Opciones de un campo de catálogo según su modelo; si depende de otro (param), usa su id asociado. Las tallas pueden
// pedirse solo las que no son de producto terminado (finished_product === false)
const useFieldOptions = (field, models) => {
  const entry = entryOf(models, field)
  const parent = field.param ? Object.values(models).find((item) => item.model === field.param) : null
  let url = entry?.url ?? null
  if (url && parent?.field) url = url.replace(`{${parent.field}}`, field[parent.field] ?? '')
  // Mientras falte el asociado la URL conserva "{...}" y no se pide nada
  const ready = !!url && !url.includes('{')
  const params = field.finished_product === false ? { with_trashed: false, is_finished_product: false } : { with_trashed: false }
  const { options } = useOptions(ready ? { url, params, listKey: entry.key, label: (item) => dataGet(entry.option, item, item.name ?? '') } : null)
  return { options, entry }
}

// Avisa al formulario las opciones cargadas de un campo (las usan las tarjetas de los asociados para mostrar nombres)
const useReportOptions = (field, options, onOptions) => {
  const signature = options.map((option) => option.value).join(',')
  useEffect(() => {
    onOptions?.(field.field, options)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])
}

// Un color o una talla que se desactivó sigue siendo del insumo: se muestra marcado como INACTIVO
const withInactive = (options, saved, optionPath, selected) => {
  const ids = [].concat(selected ?? [])
  const extra = (saved ?? [])
    .filter((item) => ids.includes(item.id) && !options.some((option) => option.value === item.id))
    .map((item) => ({ value: item.id, label: `${dataGet(optionPath, item, item.name ?? '')} (INACTIVO)`, inactive: true }))
  return [...extra, ...options]
}

const OptionsLoader = ({ field, models, onOptions }) => {
  const { options } = useFieldOptions(field, models)
  useReportOptions(field, options, onOptions)
  return null
}

const DynamicSelect = ({ field, models, value, onChange, errors, label, required, saved, onOptions }) => {
  const { options, entry } = useFieldOptions(field, models)
  useReportOptions(field, options, onOptions)
  const all = withInactive(options, saved, entry?.option, value)
  const common = { icon: 'list', label, required, errors, options: all }
  return field.cardinality === 'multiple' ? (
    <MultiSelectField {...common} value={value ?? []} onChange={onChange} />
  ) : (
    <SelectField {...common} value={value ?? null} onChange={onChange} clearable placeholder="Seleccione una opción" />
  )
}

const emptyValue = (field) => {
  if (field.type === 'boolean') return false
  if (field.type === 'selectdinamic') return field.cardinality === 'multiple' ? [] : null
  if (field.type === 'associated') return {}
  return ''
}

const SupplyEditContent = ({ supplyTypeId, supplyId }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()

  const [supplyType, setSupplyType] = useState(null)
  const [supply, setSupply] = useState(null)
  const [models, setModels] = useState({})
  const [base, setBase] = useState({ name: '', description: '' })
  const [values, setValues] = useState({})
  const [classes, setClasses] = useState({})
  // Fotos nuevas: { campo: [archivos] } o, en las asociadas, { campo: { idDelOrigen: [archivos] } }
  const [photos, setPhotos] = useState({})
  const [deletedFiles, setDeletedFiles] = useState([])
  // Opciones cargadas por campo (para los nombres de las tarjetas de los asociados)
  const [optionsByField, setOptionsByField] = useState({})
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty({ base, values }, !loading)
  // Copia de lo cargado ({ base, values, classes }): al guardar solo se manda lo que cambió
  const [saved, setSaved] = useState(null)

  usePageAction('Editar Insumo')

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const typeResponse = await supplyTypesService.find(supplyTypeId)
        const type = typeResponse.data?.supply_type ?? null
        const form = type?.settings?.form ?? []
        const nextValues = {}
        const nextClasses = {}
        form.forEach((field) => {
          if (isPhotoField(field)) return
          if (field.type === 'selectdinamic') nextClasses[field.field] = emptyValue(field)
          else nextValues[field.field] = emptyValue(field)
        })
        const response = await suppliesService.find(supplyId)
        const record = response.data?.supply ?? {}
        const nextBase = { name: record.name ?? '', description: record.description ?? '' }
        form.forEach((field) => {
          if (isPhotoField(field)) return
          if (field.type === 'selectdinamic') nextClasses[field.field] = record[field.field] ?? emptyValue(field)
          else if (field.type === 'associated') {
            // Se guarda como [{ origin_id, ids }]; en el formulario se maneja como { idDelOrigen: ids }
            nextValues[field.field] = Object.fromEntries((record.settings?.values?.[field.field] ?? []).map((row) => [row.origin_id, row.ids ?? []]))
          } else nextValues[field.field] = record.settings?.values?.[field.field] ?? emptyValue(field)
        })
        if (!active) return
        setSupplyType(type)
        setSupply(record)
        setModels(typeResponse.data?.model_types ?? {})
        setBase(nextBase)
        setValues(nextValues)
        setClasses(nextClasses)
        setSaved({ base: nextBase, values: nextValues, classes: nextClasses })
      } catch (error) {
        if (!active) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el insumo')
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
  }, [supplyTypeId, supplyId])

  const form = supplyType?.settings?.form ?? []

  // Quita el error de un campo y los de sus filas ('values.sizes', 'values.sizes.0.ids'…)
  const clearError = (...keys) =>
    setErrors((current) => {
      const next = { ...current }
      Object.keys(next).forEach((key) => {
        if (keys.some((item) => key === item || key.startsWith(`${item}.`))) next[key] = undefined
      })
      return next
    })

  const setValue = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }))
    clearError(`values.${field}`)
  }

  const setClass = (field, value) => {
    setClasses((current) => ({ ...current, [field]: value }))
    clearError(`class.${field}`)
  }

  const reportOptions = (field, options) => setOptionsByField((current) => ({ ...current, [field]: options }))

  // Elementos elegidos en el campo de origen de un asociado (ids si es de catálogo, lo escrito si no). Por defecto con
  // lo que hay en el formulario; `state` permite calcularlo con la copia de lo cargado
  const originValuesOf = (origin, state = { values, classes }) =>
    [origin?.model ? state.classes[origin.field] : state.values[origin?.field]].flat().filter((value) => value !== null && value !== undefined && value !== '')

  // values con las listas asociadas como [{ origin_id, ids }] (una fila por elemento elegido en el origen), ordenadas
  // para comparar sin depender del orden
  const sentValuesOf = (state) => ({
    ...state.values,
    ...Object.fromEntries(
      form
        .filter((field) => field.type === 'associated' && field.model)
        .map((field) => [
          field.field,
          originValuesOf(form.find((other) => other.field === field.associated_to), state)
            .map((originId) => ({ origin_id: originId, ids: [...(state.values[field.field]?.[originId] ?? [])].sort() }))
            .sort((a, b) => String(a.origin_id).localeCompare(String(b.origin_id))),
        ]),
    ),
  })

  const photosOf = (field, originId) => (originId === null ? (photos[field.field] ?? []) : (photos[field.field]?.[originId] ?? []))

  const updatePhotos = (field, originId, update) =>
    setPhotos((current) => {
      const list = originId === null ? (current[field.field] ?? []) : (current[field.field]?.[originId] ?? [])
      return { ...current, [field.field]: originId === null ? update(list) : { ...current[field.field], [originId]: update(list) } }
    })

  const addPhotos = (field, originId) => (files) => {
    updatePhotos(field, originId, (list) => (field.cardinality === 'multiple' ? [...list, ...files] : files.slice(0, 1)))
    clearError(originId === null ? `photos.${field.field}` : `photos.${field.field}.${originId}`)
  }

  const removePhoto = (field, originId) => (index) => updatePhotos(field, originId, (list) => list.filter((_, i) => i !== index))

  // Fotos que el insumo ya tiene en ese campo (y elemento del origen); con una sola foto, elegir otra reemplaza la actual
  const filesOf = (field, originId) =>
    field.cardinality !== 'multiple' && photosOf(field, originId).length
      ? []
      : (supply?.files ?? [])
          .filter((file) => file.settings?.field === field.field && (file.settings?.origin_id ?? null) === originId && !deletedFiles.includes(file.id))
          .map((file) => ({ id: file.id, uri: fileUrl(file.path), name: file.name }))

  // Cuerpo parcial: lo que cambió respecto a lo cargado, fotos solo con archivos nuevos y deleted_files solo si hay
  const partialPayload = () => {
    const current = { base, values, classes }
    const before = saved ?? current
    const changedValues = changedFields(sentValuesOf(current), sentValuesOf(before))
    const changedClass = changedFields(classes, before.classes)
    // Solo las fotos nuevas de los campos (y de los elementos que siguen elegidos en el origen)
    const photoPayload = {}
    form.filter(isPhotoField).forEach((field) => {
      if (field.type === 'photo') {
        if (photos[field.field]?.length) photoPayload[field.field] = photos[field.field]
      } else {
        const origin = form.find((other) => other.field === field.associated_to)
        const byOrigin = Object.fromEntries(originValuesOf(origin).filter((originId) => photos[field.field]?.[originId]?.length).map((originId) => [originId, photos[field.field][originId]]))
        if (!isEmpty(byOrigin)) photoPayload[field.field] = byOrigin
      }
    })
    return {
      ...changedFields(base, before.base),
      ...(isEmpty(changedValues) ? {} : { values: changedValues }),
      ...(isEmpty(changedClass) ? {} : { class: changedClass }),
      ...(isEmpty(photoPayload) ? {} : { photos: photoPayload }),
      ...(deletedFiles.length ? { deleted_files: deletedFiles } : {}),
    }
  }

  const save = async () => {
    const payload = partialPayload()
    if (isEmpty(payload)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: 'Editar Insumo',
      message: 'Se guardará la nueva información del insumo en el sistema.',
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
      const response = await suppliesService.update(supplyId, payload)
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

  const feedback = (list) =>
    list.map((message, index) => (
      <View key={index} style={styles.feedback}>
        <Feather name="alert-circle" size={13} color={theme.danger} />
        <Text style={styles.feedbackText}>{message}</Text>
      </View>
    ))

  // Foto general del insumo
  const renderPhoto = (field) => {
    const required = (field.rules ?? []).includes('required')
    const list = errorsOf(errors, 'photos', field.field)
    return (
      <View key={field.id} style={styles.group}>
        <FieldLabel icon="camera" label={labelOf(field)} required={required} />
        <View style={[styles.photoBox, list.length > 0 && styles.photoBoxInvalid]}>
          <SupplyPhotoGrid
            multiple={field.cardinality === 'multiple'}
            files={filesOf(field, null)}
            uploads={photosOf(field, null)}
            onAdd={addPhotos(field, null)}
            onRemoveUpload={removePhoto(field, null)}
            onRemoveFile={(id) => setDeletedFiles((current) => [...current, id])}
            invalid={list.length > 0}
          />
        </View>
        {feedback(list)}
      </View>
    )
  }

  // Campos «asociado a» del mismo origen: una tarjeta por cada elemento elegido en el origen, con sus valores y fotos
  const renderAssociated = (field) => {
    // Los asociados al mismo origen se muestran juntos, una sola vez
    if (form.find((other) => other.type === 'associated' && other.associated_to === field.associated_to) !== field) return null
    const origin = form.find((other) => other.field === field.associated_to)
    const fields = form.filter((other) => other.type === 'associated' && other.associated_to === field.associated_to)
    const originIds = originValuesOf(origin)
    const originOptions = origin?.model ? withInactive(optionsByField[origin.field] ?? [], supply?.related?.[origin.field], entryOf(models, origin)?.option, originIds) : []
    const required = fields.some((item) => (item.rules ?? []).includes('required'))
    const title = `${fields.map(labelOf).join(' y ')} por ${origin ? labelOf(origin).toLowerCase() : ''}`

    return (
      <View key={`associated-${field.associated_to}`} style={styles.group}>
        {fields
          .filter((item) => item.model)
          .map((item) => (
            <OptionsLoader key={item.field} field={item} models={models} onOptions={reportOptions} />
          ))}
        <FieldLabel icon="layers" label={title} required={required} />
        {originIds.length === 0 ? (
          <Text style={styles.assocEmpty}>Elija primero {origin?.label?.toLowerCase()}.</Text>
        ) : (
          originIds.map((originId, index) => {
            const originOption = originOptions.find((option) => String(option.value) === String(originId))
            const fieldErrors = (item) =>
              item.model
                ? [...errorList(errors[`values.${item.field}.${index}.origin_id`]), ...errorList(errors[`values.${item.field}.${index}.ids`])]
                : errorsOf(errors, 'photos', `${item.field}.${originId}`)
            const invalid = fields.some((item) => fieldErrors(item).length > 0)
            return (
              <View key={String(originId)} style={[styles.assocCard, invalid && styles.assocCardInvalid]}>
                <View style={styles.assocHead}>
                  <Text style={styles.assocName} numberOfLines={2}>
                    {String(originOption?.label ?? originId).replace(' (INACTIVO)', '')}
                  </Text>
                  {originOption?.inactive ? <StatusPill label="Inactivo" tone="gray" /> : null}
                  <Text style={styles.assocCount}>
                    {fields
                      .map((item) => `${item.model ? (values[item.field]?.[originId] ?? []).length : filesOf(item, originId).length + photosOf(item, originId).length} ${item.label.toLowerCase()}`)
                      .join(' · ')}
                  </Text>
                </View>
                {fields.map((item) => {
                  const list = fieldErrors(item)
                  if (item.model) {
                    const selectedIds = values[item.field]?.[originId] ?? []
                    const options = withInactive(optionsByField[item.field] ?? [], supply?.associated?.[item.field], entryOf(models, item)?.option, selectedIds)
                    return (
                      <MultiSelectField
                        key={item.field}
                        icon="list"
                        label={labelOf(item)}
                        errors={list}
                        options={options}
                        value={selectedIds}
                        onChange={(next) => {
                          setValues((current) => ({ ...current, [item.field]: { ...current[item.field], [originId]: next } }))
                          clearError(`values.${item.field}`)
                        }}
                      />
                    )
                  }
                  return (
                    <View key={item.field} style={{ marginBottom: 8 }}>
                      <Text style={styles.assocLabel}>{labelOf(item)}</Text>
                      <SupplyPhotoGrid
                        multiple={item.cardinality === 'multiple'}
                        files={filesOf(item, originId)}
                        uploads={photosOf(item, originId)}
                        onAdd={addPhotos(item, originId)}
                        onRemoveUpload={removePhoto(item, originId)}
                        onRemoveFile={(id) => setDeletedFiles((current) => [...current, id])}
                        invalid={list.length > 0}
                      />
                      {feedback(list)}
                    </View>
                  )
                })}
              </View>
            )
          })
        )}
        {fields.map((item) => (
          <View key={item.field}>{feedback(errorList(errors[`values.${item.field}`]))}</View>
        ))}
      </View>
    )
  }

  const renderField = (field) => {
    if (field.type === 'photo') return renderPhoto(field)
    if (field.type === 'associated') return renderAssociated(field)

    const required = (field.rules ?? []).includes('required')
    const label = labelOf(field)

    if (field.type === 'selectdinamic') {
      return (
        <DynamicSelect
          key={field.id}
          field={field}
          models={models}
          label={label}
          required={required}
          errors={errorsOf(errors, 'class', field.field)}
          value={classes[field.field]}
          saved={supply?.related?.[field.field]}
          onOptions={reportOptions}
          onChange={(next) => setClass(field.field, next)}
        />
      )
    }

    const common = { label, errors: errorsOf(errors, 'values', field.field) }
    const value = values[field.field]
    if (field.type === 'boolean') {
      return <SwitchField key={field.id} {...common} icon="check-square" value={!!value} onValueChange={(next) => setValue(field.field, next)} />
    }
    if (field.type === 'date') {
      return <DateField key={field.id} {...common} required={required} value={value} onChange={(next) => setValue(field.field, next)} />
    }
    if (field.type === 'select') {
      const options = Object.values(field.options ?? {}).map((item) => ({ value: String(item).trim(), label: String(item).trim() }))
      return (
        <SelectField
          key={field.id}
          {...common}
          icon="list"
          required={required}
          options={options}
          value={value || null}
          onChange={(next) => setValue(field.field, next)}
          placeholder="Seleccione una opción"
          clearable
        />
      )
    }
    // text, textarea, number y datetime se escriben; como en la web, el texto pasa a mayúsculas
    const isText = field.type === 'text' || field.type === 'textarea'
    return (
      <InputField
        key={field.id}
        {...common}
        icon={field.type === 'number' ? 'hash' : field.type === 'datetime' ? 'clock' : 'edit-3'}
        required={required}
        upper={isText}
        value={value === null || value === undefined ? '' : String(value)}
        onChangeText={(text) => setValue(field.field, text)}
        keyboardType={field.type === 'number' ? 'numeric' : 'default'}
        multiline={field.type === 'textarea'}
        placeholder={field.type === 'datetime' ? 'AAAA-MM-DD HH:mm' : label}
      />
    )
  }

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
            {supplyType ? (
              <View style={styles.parent}>
                <Feather name="corner-down-right" size={16} color={theme.navyText} />
                <Text style={styles.parentText} numberOfLines={1}>
                  Tipo de insumo: {supplyType.name}
                </Text>
              </View>
            ) : null}

            <View style={styles.card}>
              <View style={styles.sectionHead}>
                <Feather name="info" size={18} color={theme.red} />
                <Text style={styles.sectionTitle}>Información</Text>
              </View>
              <InputField
                icon="type"
                label="Nombre"
                required
                upper
                value={base.name}
                onChangeText={(text) => {
                  setBase((current) => ({ ...current, name: text }))
                  clearError('name')
                }}
                errors={errors.name}
                placeholder="Nombre"
              />
              <InputField
                icon="align-left"
                label="Descripción"
                required
                upper
                value={base.description}
                onChangeText={(text) => {
                  setBase((current) => ({ ...current, description: text }))
                  clearError('description')
                }}
                errors={errors.description}
                placeholder="Descripción"
                multiline
              />
            </View>

            <View style={styles.card}>
              <View style={styles.sectionHead}>
                <Feather name="list" size={18} color={theme.red} />
                <Text style={styles.sectionTitle}>Datos del insumo</Text>
              </View>
              {form.length ? form.map(renderField) : <Text style={styles.emptyText}>Este tipo de insumo no tiene campos configurados.</Text>}
            </View>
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

const SupplyEdit = (props) => (
  <FormGate>
    <SupplyEditContent {...props} />
  </FormGate>
)

export default SupplyEdit
