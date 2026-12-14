import { useEffect, useMemo, useRef, useState } from 'react'
import FormGate, { useGateTask } from '../FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { createCrudService } from '../../services/crud.service'
import useOptions from '../../hooks/useOptions'
import { useDirty } from '../../hooks/useDiscardGuard'
import useChangedFields from '../../hooks/useChangedFields'
import { isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'
import { getPath, setPath } from '../../modules/catalogs'
import { faIconNames } from '../../utils/icons'
import { requiredErrors } from '../../utils/required'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../Button'
import NavIcon from '../NavIcon'
import FormScreen, { FormFooter, FormScroll } from '../FormScreen'
import { DateField, InputField, SelectField, SwitchField } from '../forms'
import { cardShadow, radius } from '../../theme/layout'
import Spinner from '../Spinner'

/**
 * Formulario genérico de crear o editar un registro de un catálogo (equivalente a Create.js y Edit.js de la web).
 * Lo que se escribe pasa a MAYÚSCULAS, como en la web (salvo `nameUpper: false`). Primero revisa los obligatorios
 * (sin preguntar si faltan), luego pide confirmación y, si el backend responde 422, muestra cada error debajo de su
 * campo y lleva la vista al primero. Salir con datos escritos pide confirmación (FormScreen `dirty`).
 *
 * @param {Object} config - Entrada de CATALOGS (o su `children`)
 * @param {string|number} [id] - Si viene, es edición
 * @param {string|number} [parentId] - Sub-catálogos: id del padre (se envía como config.parentKey solo al crear)
 * @param {string} [parentLabel] - Sub-catálogos: "Categoría: JEAN" (se muestra arriba del formulario)
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, gap: 12 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.tints.blue.bg, borderRadius: radius.input, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.tints.blue.fg },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
})

// Límites del backend (la mayoría de catálogos: nombre 50, descripción 255, código numérico de 2 a 5 dígitos)
const NAME_MAX = 50
const DESCRIPTION_MAX = 255
const NUMBER_MAX = 5
const TEXT_MAX = 255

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

const CrudFormContent = ({ config, id, parentId, parentLabel }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const editing = id !== undefined && id !== null
  const service = useMemo(() => createCrudService(config.base), [config.base])
  const [values, setValues] = useState(() => emptyValues(config))
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(editing)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)
  const dirty = useDirty(values, !loading)
  const changes = useChangedFields(values, !loading)
  const descriptionRef = useRef(null)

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

  // Obligatorios del formulario: nombre, descripción (si la tiene) y los campos extra marcados como `required`
  const requiredKeys = ['name', ...(config.noDescription ? [] : ['description']), ...(config.fields ?? []).filter((field) => field.required && field.type !== 'switch').map((field) => field.key)]

  const save = async () => {
    if (saving) return
    const missing = requiredErrors(values, requiredKeys, getPath)
    if (Object.keys(missing).length) {
      setErrors((current) => ({ ...current, ...missing }))
      toast.error('Completa los campos obligatorios.')
      return
    }
    // Al editar solo se manda lo que cambió; si no cambió nada, se avisa y no se llama
    const payload = editing ? changes(values) : structuredClone(values)
    if (editing && isEmpty(payload)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    if (!editing && config.parentKey) payload[config.parentKey] = Number(parentId)
    const ok = await confirm({
      icon: 'question',
      title: `${editing ? 'Editar' : 'Crear'} ${config.singular}`,
      message: `Se guardará ${editing ? 'la nueva información' : 'la información'} de ${config.singular.toLowerCase()} en el sistema.`,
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
      const response = await (editing ? service.update(id, payload) : service.store(payload))
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      // Se libera el botón antes de mostrar los errores (el estado "ocupado" no queda pegado tras un 422)
      setSaving(false)
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        toast.info(noChangesMessage(error))
        return
      }
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar')
      }
    }
  }

  const nameUpper = config.nameUpper !== false
  const hasDescription = !config.noDescription

  return (
    <FormScreen dirty={dirty && !saving}>
      <FormScroll contentContainerStyle={styles.scroll}>
        {loading ? (
          <View style={styles.loading}>
            <Spinner screen>
              <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <>
            {parentLabel ? (
              <View style={styles.parent}>
                <Feather name="corner-down-right" size={16} color={theme.navyText} />
                <Text style={styles.parentText}>{parentLabel}</Text>
              </View>
            ) : null}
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
                maxLength={config.nameMax ?? NAME_MAX}
                returnKeyType={hasDescription ? 'next' : 'done'}
                // "Siguiente" pasa a Descripción SIN cerrar el teclado (blurOnSubmit por compatibilidad en Android)
                submitBehavior={hasDescription ? 'submit' : 'blurAndSubmit'}
                blurOnSubmit={!hasDescription}
                onSubmitEditing={hasDescription ? () => descriptionRef.current?.focus() : undefined}
              />
              {config.nameHint ? <Text style={styles.hint}>{config.nameHint}</Text> : null}
              {hasDescription ? (
                <InputField
                  ref={descriptionRef}
                  icon="align-left"
                  label="Descripción"
                  required
                  upper={nameUpper}
                  value={values.description}
                  onChangeText={(text) => set('description', text)}
                  errors={errors.description}
                  placeholder="Descripción"
                  maxLength={DESCRIPTION_MAX}
                  multiline
                />
              ) : null}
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
                const numeric = field.type === 'number'
                return (
                  <InputField
                    key={field.key}
                    {...common}
                    required={field.required}
                    upper={!!field.upper}
                    prefix={field.slash ? '/' : undefined}
                    value={field.slash ? String(value ?? '').replace(/^[/]+/, '') : value}
                    onChangeText={(text) => {
                      // Código numérico: solo dígitos (el teclado numérico deja escribir "-", ",", "." y espacios)
                      if (numeric) return set(field.key, text.replace(/\D/g, ''))
                      return set(field.key, field.slash ? (text.replace(/^[/]+/, '') ? `/${text.replace(/^[/]+/, '')}` : '') : text)
                    }}
                    keyboardType={numeric ? 'number-pad' : 'default'}
                    maxLength={field.maxLength ?? (numeric ? NUMBER_MAX : TEXT_MAX)}
                    placeholder={field.placeholder ?? field.label}
                  />
                )
              })}
            </View>
          </>
        )}
      </FormScroll>
      {loading ? null : (
        <FormFooter>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </FormFooter>
      )}
    </FormScreen>
  )
}

const CrudForm = (props) => (
  <FormGate>
    <CrudFormContent {...props} />
  </FormGate>
)

export default CrudForm
