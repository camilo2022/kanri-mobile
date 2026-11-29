import { useEffect, useState } from 'react'
import FormGate, { useGateTask } from '../../components/FormGate'
import { Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import useOptions from '../../hooks/useOptions'
import { suppliesService, supplyTypesService } from '../../services/supplyTypes.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import { DateField, InputField, SelectField, SwitchField } from '../../components/forms'
import MultiSelectField from '../../components/MultiSelectField'
import { dataGet } from './helpers'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'

/**
 * Crear o editar un insumo (supplyTypes/supplies/Create.js y Edit.js de la web) con el patrón móvil: secciones en
 * tarjetas y un único botón "Guardar" fijo abajo. Además de nombre y descripción, el formulario se arma con los
 * campos que el tipo de insumo definió en `settings.form`:
 *  - campos normales → se guardan en `values.<campo>` (y en `settings.values`)
 *  - selects dinámicos (`selectdinamic`) → se guardan en `class.<campo>` (un id o una lista de ids)
 *
 * @param {string|number} props.supplyTypeId
 * @param {string|number} [props.supplyId] - Si viene, es edición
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
})

// Errores de un campo: 'values.color', y para listas 'class.sizes.0'
const errorsOf = (errors, group, field) =>
  Object.keys(errors)
    .filter((key) => (key === `${group}.${field}` || key.startsWith(`${group}.${field}.`)) && errors[key])
    .flatMap((key) => [].concat(errors[key]))

// Select cuyas opciones vienen de la API según el modelo del campo; si depende de otro (param), usa su id asociado
const DynamicSelect = ({ field, models, value, onChange, errors, label, required }) => {
  const entryKey = Object.keys(models).find((key) => models[key]?.model === field.model)
  const entry = entryKey ? models[entryKey] : null
  const parent = field.param ? Object.values(models).find((item) => item.model === field.param) : null
  let url = entry?.url ?? null
  if (url && parent?.field) url = url.replace(`{${parent.field}}`, field[parent.field] ?? '')
  // Mientras falte el asociado la URL conserva "{...}" y no se pide nada
  const ready = !!url && !url.includes('{')
  const { options } = useOptions(ready ? { url, params: { with_trashed: false }, listKey: entryKey, label: (item) => dataGet(entry.option, item, item.name ?? '') } : null)
  const common = { icon: 'list', label, required, errors, options }
  return field.cardinality === 'multiple' ? (
    <MultiSelectField {...common} value={value ?? []} onChange={onChange} />
  ) : (
    <SelectField {...common} value={value ?? null} onChange={onChange} clearable placeholder="Seleccione una opción" />
  )
}

const emptyValue = (field) => {
  if (field.type === 'boolean') return false
  if (field.type === 'selectdinamic') return field.cardinality === 'multiple' ? [] : null
  return ''
}

const SupplyFormContent = ({ supplyTypeId, supplyId }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const editing = supplyId !== undefined && supplyId !== null

  const [supplyType, setSupplyType] = useState(null)
  const [models, setModels] = useState({})
  const [base, setBase] = useState({ name: '', description: '' })
  const [values, setValues] = useState({})
  const [classes, setClasses] = useState({})
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty({ base, values }, !loading)

  usePageAction(`${editing ? 'Editar' : 'Crear'} Insumo`)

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
          if (field.type === 'selectdinamic') nextClasses[field.field] = emptyValue(field)
          else nextValues[field.field] = emptyValue(field)
        })
        let nextBase = { name: '', description: '' }
        if (editing) {
          const response = await suppliesService.find(supplyId)
          const supply = response.data?.supply ?? {}
          nextBase = { name: supply.name ?? '', description: supply.description ?? '' }
          form.forEach((field) => {
            if (field.type === 'selectdinamic') nextClasses[field.field] = supply[field.field] ?? emptyValue(field)
            else nextValues[field.field] = supply.settings?.values?.[field.field] ?? emptyValue(field)
          })
        }
        if (!active) return
        setSupplyType(type)
        setModels(typeResponse.data?.model_types ?? {})
        setBase(nextBase)
        setValues(nextValues)
        setClasses(nextClasses)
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

  const clearError = (key) => setErrors((current) => ({ ...current, [key]: undefined }))

  const setValue = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }))
    clearError(`values.${field}`)
  }

  const setClass = (field, value) => {
    setClasses((current) => ({ ...current, [field]: value }))
    clearError(`class.${field}`)
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: `${editing ? 'Editar' : 'Crear'} Insumo`,
      message: `Se guardará ${editing ? 'la nueva información' : 'la información'} del insumo en el sistema.`,
      question: '¿Deseas continuar?',
      confirmText: editing ? 'Sí, actualizar' : 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...base,
        supply_type_id: Number(supplyTypeId),
        values,
        class: classes,
        settings: { values: { ...values } },
      }
      const response = await (editing ? suppliesService.update(supplyId, payload) : suppliesService.store(payload))
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo guardar')
      }
      setSaving(false)
    }
  }

  const renderField = (field) => {
    const required = (field.rules ?? []).includes('required')
    const label = field.label ? field.label.charAt(0) + field.label.slice(1).toLowerCase() : field.field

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
        <SelectField key={field.id} {...common} icon="list" required={required} options={options} value={value || null} onChange={(next) => setValue(field.field, next)} placeholder="Seleccione una opción" clearable />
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

  const form = supplyType?.settings?.form ?? []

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

const SupplyForm = (props) => (
  <FormGate>
    <SupplyFormContent {...props} />
  </FormGate>
)

export default SupplyForm
