import { useEffect, useMemo, useState } from 'react'
import FormGate, { useGateTask } from '../FormGate'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { createCrudService } from '../../services/crud.service'
import useOptions from '../../hooks/useOptions'
import { getPath, setPath } from '../../modules/catalogs'
import { faIconNames } from '../../utils/icons'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../Button'
import NavIcon from '../NavIcon'
import { DateField, InputField, SelectField, SwitchField } from '../forms'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Spinner from '../Spinner'


/**
 * Formulario genérico de crear o editar un registro de un catálogo (equivalente a Create.js y Edit.js de la web).
 * Lo que se escribe pasa a MAYÚSCULAS, como en la web (salvo `nameUpper: false`). Antes de guardar pide
 * confirmación y, si el backend responde 422, muestra cada error debajo de su campo.
 *
 * @param {Object} config - Entrada de CATALOGS (o su `children`)
 * @param {string|number} [id] - Si viene, es edición
 * @param {string|number} [parentId] - Sub-catálogos: id del padre (se envía como config.parentKey)
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
})

const emptyValues = (config) => {
  const values = { name: '' }
  if (!config.noDescription) values.description = ''
  ;(config.fields ?? []).forEach((field) => {
    setPath(values, field.key, field.type === 'switch' ? false : field.type === 'select' ? null : '')
  })
  return values
}

// Select cuyas opciones vienen de la API
const RemoteSelect = ({ field, ...props }) => {
  const { options } = useOptions(field.options)
  return <SelectField {...props} options={options} />
}

const iconOptions = faIconNames().map((name) => ({ label: name, value: name }))

const CrudFormContent = ({ config, id, parentId }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const editing = id !== undefined && id !== null
  const service = useMemo(() => createCrudService(config.base), [config.base])
  const [values, setValues] = useState(() => emptyValues(config))
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(editing)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)

  usePageAction(`${editing ? 'Editar' : 'Crear'} ${config.singular}`)

  useEffect(() => {
    if (!editing) return
    let active = true
    service
      .find(id)
      .then((response) => {
        if (!active) return
        const record = response.data?.[config.itemKey] ?? {}
        const next = { name: record.name ?? '' }
        if (!config.noDescription) next.description = record.description ?? ''
        ;(config.fields ?? []).forEach((field) => {
          const value = getPath(record, field.valuePath ?? field.key)
          if (field.type === 'switch') setPath(next, field.key, !!value)
          else if (field.type === 'select') setPath(next, field.key, value ?? null)
          else setPath(next, field.key, String(value ?? '').slice(0, field.type === 'date' ? 10 : 255))
        })
        setValues(next)
      })
      .catch((error) => {
        toast.error(error?.error?.message ?? 'No se pudo cargar el registro')
        router.back()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const set = (key, value) => {
    setValues((current) => setPath(structuredClone(current), key, value))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: `${editing ? 'Editar' : 'Crear'} ${config.singular}`,
      message: `Se guardará ${editing ? 'la nueva información' : 'la información'} de ${config.singular.toLowerCase()} en el sistema.`,
      question: '¿Deseas continuar?',
      confirmText: editing ? 'Sí, actualizar' : 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      const payload = structuredClone(values)
      if (config.parentKey) payload[config.parentKey] = Number(parentId)
      const response = await (editing ? service.update(id, payload) : service.store(payload))
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar')
      }
      setSaving(false)
    }
  }

  const nameUpper = config.nameUpper !== false

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loading}>
            <Spinner screen>
              <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <View style={styles.card}>
            <InputField
              icon="type"
              label={config.nameLabel ?? 'Nombre'}
              required
              upper={nameUpper}
              value={values.name}
              onChangeText={(text) => set('name', text)}
              errors={errors.name}
              placeholder="Nombre"
              maxLength={config.nameMax}
            />
            {config.nameHint ? <Text style={styles.hint}>{config.nameHint}</Text> : null}
            {config.noDescription ? null : (
              <InputField
                icon="align-left"
                label="Descripción"
                required
                upper={nameUpper}
                value={values.description}
                onChangeText={(text) => set('description', text)}
                errors={errors.description}
                placeholder="Descripción"
                multiline
              />
            )}
            {(config.fields ?? []).map((field) => {
              const common = { icon: field.icon, label: field.label, errors: errors[field.key] }
              const value = getPath(values, field.key)
              if (field.type === 'switch') {
                return <SwitchField key={field.key} {...common} value={value} onValueChange={(next) => set(field.key, next)} />
              }
              if (field.type === 'date') {
                // `after`: la fecha va después de otra (como el min y el disabled de "Fecha fin" en la web: sin la
                // de inicio no se elige y el mínimo es el día siguiente)
                const reference = field.after ? String(getPath(values, field.after) ?? '').slice(0, 10) : ''
                const minimumDate = reference ? new Date(`${reference}T12:00:00`) : undefined
                if (minimumDate) minimumDate.setDate(minimumDate.getDate() + 1)
                return (
                  <DateField
                    key={field.key}
                    {...common}
                    required={field.required}
                    value={value}
                    onChange={(next) => set(field.key, next)}
                    disabled={!!field.after && !reference}
                    minimumDate={minimumDate}
                  />
                )
              }
              if (field.type === 'select') {
                return (
                  <RemoteSelect
                    key={field.key}
                    field={field}
                    {...common}
                    required={field.required}
                    value={value}
                    onChange={(next) => set(field.key, next)}
                  />
                )
              }
              if (field.type === 'icon') {
                return (
                  <SelectField
                    key={field.key}
                    {...common}
                    required={field.required}
                    options={iconOptions}
                    value={value}
                    onChange={(next) => set(field.key, next)}
                    placeholder="Elige un ícono"
                    renderIcon={(name, color) => <NavIcon name={name} size={16} color={color} />}
                  />
                )
              }
              return (
                <InputField
                  key={field.key}
                  {...common}
                  required={field.required}
                  upper={!!field.upper}
                  prefix={field.slash ? '/' : undefined}
                  value={field.slash ? String(value ?? '').replace(/^[/]+/, '') : value}
                  onChangeText={(text) => set(field.key, field.slash ? (text.replace(/^[/]+/, '') ? `/${text.replace(/^[/]+/, '')}` : '') : text)}
                  keyboardType={field.type === 'number' ? 'number-pad' : 'default'}
                  placeholder={field.placeholder ?? field.label}
                />
              )
            })}

          </View>
        )}
      </ScrollView>
      {loading ? null : (
        <View style={[styles.footer, { paddingBottom: insets.bottom + NAV_SPACE + 12 }]}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </View>
      )}
    </KeyboardAvoidingView>
  )
}

const CrudForm = (props) => (
  <FormGate>
    <CrudFormContent {...props} />
  </FormGate>
)

export default CrudForm
