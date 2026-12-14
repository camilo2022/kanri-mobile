import { useEffect, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import NotificationTypesService from '../../services/notificationTypes.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { FieldLabel, InputField, SelectField } from '../../components/forms'
import MultiSelectField from '../../components/MultiSelectField'
import NavIcon from '../../components/NavIcon'
import Spinner from '../../components/Spinner'
import { useDirty } from '../../hooks/useDiscardGuard'
import { isNoChanges, noChangesMessage } from '../../utils/changedFields'
import ColorField from '../processes/ColorField'
import IconSheet from './IconSheet'
import {
  RECIPIENT_KEYS,
  RECIPIENT_TITLES,
  colorOf,
  defaultFormat,
  chipLabels,
  deleteWholeChips,
  fieldsOf,
  previewParts,
  toDisplay,
  toRaw,
  formatOptions,
  htmlToText,
  loadRecipientOptions,
  previewMessage,
  recipientsPayload,
  savedSelection,
  textToHtml,
} from './notificationTypesModel'

/**
 * Crear una alerta o configurar una existente (Settings.js de la web), adaptado al celular:
 *  1. Datos generales: disparador y condiciones (solo al crear), parámetros, nombre, título, ícono y color.
 *  2. Mensaje: texto con variables. En vez del editor HTML de la web, se escribe texto y se insertan las variables
 *     ({{clave}}) donde está el cursor; al guardar se arma el mismo HTML que el editor de la web (<p> y
 *     <span data-variable data-format>). Un mensaje con formato de la web (negrita, listas, colores) se conserva
 *     mientras no se edite aquí.
 *  3. Destinatarios: roles (permisos), áreas (cargos), usuarios y procesos.
 *  4. Vista previa de la notificación.
 * Los errores 422 del backend salen bajo cada campo (settings.title, settings.message, settings.recipients…).
 */
const TOKEN = /\{\{([a-z0-9_]+)\}\}/g

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: t.navy, alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.onBrand },
  headTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  tag: { alignSelf: 'flex-start', backgroundColor: t.infoSoft, borderRadius: radius.chip, paddingHorizontal: 12, paddingVertical: 5, marginBottom: 12 },
  tagText: { fontFamily: font.interSemi, fontSize: 12, color: t.navyText },
  iconButton: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surfaceAlt, borderWidth: 1.5, borderColor: t.border, borderRadius: radius.button, paddingHorizontal: 14, minHeight: 52 },
  iconInvalid: { borderColor: t.danger },
  tile: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  iconText: { flex: 1, fontFamily: font.montserrat, fontSize: 15, color: t.textEmphasis },
  group: { marginBottom: 16 },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  swatch: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: t.textEmphasis },
  vars: { gap: 8, marginBottom: 14 },
  varsTitle: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.textEmphasis, marginBottom: 2 },
  varCard: { borderWidth: 1, borderColor: t.border, borderRadius: radius.input, overflow: 'hidden' },
  varHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 44, backgroundColor: t.tertiaryBg },
  varHeadText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.textEmphasis },
  varBody: { padding: 12, gap: 10 },
  chipLabel: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 0.6, color: t.textMuted, textTransform: 'uppercase', marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: t.infoSoft, borderRadius: radius.chip, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontFamily: font.interSemi, fontSize: 12, color: t.navyText },
  note: { flexDirection: 'row', gap: 8, backgroundColor: t.infoSoft, borderRadius: radius.input, padding: 10, marginBottom: 14 },
  noteText: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.navyText },
  error: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  errorText: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
  toast: { flexDirection: 'row', gap: 12, backgroundColor: t.bg, borderRadius: radius.input, borderWidth: 1, borderColor: t.border, padding: 12, marginBottom: 10 },
  toastBody: { flex: 1, gap: 2 },
  toastTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  chipInline: { backgroundColor: t.infoSoft, color: t.navyText, fontFamily: font.interSemi },
  toastText: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  toastTime: { fontFamily: font.inter, fontSize: 11, color: t.gray500, marginTop: 2 },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
})

const Section = ({ number, title, children, styles }) => (
  <View style={styles.card}>
    <View style={styles.head}>
      <View style={styles.num}>
        <Text style={styles.numText}>{number}</Text>
      </View>
      <Text style={styles.headTitle}>{title}</Text>
    </View>
    {children}
  </View>
)

const Feedback = ({ messages, styles, theme }) =>
  messages.map((message, index) => (
    <View key={index} style={styles.error}>
      <Feather name="alert-circle" size={13} color={theme.danger} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  ))

/** @param {{ eventKey?: string, alertId?: string|number }} props - `eventKey` al crear, `alertId` al configurar */
const AlertForm = ({ eventKey, alertId }) => {
  const isCreate = !!eventKey
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  // Datos del servidor
  const [event, setEvent] = useState(null)
  const [alert, setAlert] = useState(null)
  const [modelTypes, setModelTypes] = useState({})
  const [formats, setFormats] = useState({})
  const [recipientOptions, setRecipientOptions] = useState({})
  const [byProcessOf, setByProcessOf] = useState({})
  // Formulario
  const [triggerKey, setTriggerKey] = useState('')
  const [conditionValues, setConditionValues] = useState({})
  const [parameterValues, setParameterValues] = useState({})
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [icon, setIcon] = useState('FaBell')
  const [color, setColor] = useState('')
  const [text, setText] = useState('')
  const [varFormats, setVarFormats] = useState({})
  const [touched, setTouched] = useState(false)
  const [originalHtml, setOriginalHtml] = useState('')
  const [rich, setRich] = useState(false)
  const [selected, setSelected] = useState({})
  // Interfaz
  const [iconOpen, setIconOpen] = useState(false)
  const [openVar, setOpenVar] = useState(0)
  const [selection, setSelection] = useState({ start: 0, end: 0 })
  const [forceSelection, setForceSelection] = useState(false)

  const values = { triggerKey, conditionValues, parameterValues, name, title, icon, color, text, varFormats, selected }
  const dirty = useDirty(values, !loading)

  usePageAction(isCreate ? 'Crear Alerta' : 'Editar Alerta')

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const response = isCreate ? await NotificationTypesService.all({ per_page: 1 }) : await NotificationTypesService.find(alertId)
        if (!active) return
        const data = response.data
        const types = data.model_types ?? {}
        let initial = {}

        if (isCreate) {
          const found = (data.events ?? []).find((item) => item.settings.key === eventKey)
          if (!found) throw new Error('El evento no existe.')
          setEvent(found)
        } else {
          const record = data.notification_type
          if (!record) throw new Error('La alerta no existe.')
          const saved = record.settings ?? {}
          setAlert(record)
          setName(record.name ?? '')
          setTitle(saved.title ?? '')
          setIcon(saved.icon || 'FaBell')
          setColor(saved.color ?? '')
          const parsed = htmlToText(saved.message)
          setText(parsed.text)
          setVarFormats(parsed.formats)
          setOriginalHtml(saved.message ?? '')
          setRich(parsed.rich)
          setParameterValues(Object.fromEntries(Object.entries(saved.parameters ?? {}).map(([key, value]) => [key, String(value ?? '')])))
          setByProcessOf(Object.fromEntries((saved.recipients ?? []).map((recipient) => [recipient.model_type, !!recipient.by_process])))
          initial = savedSelection(record.recipients)
        }
        setModelTypes(types)
        setFormats(data.formats ?? {})

        // Las listas de destinatarios se piden todas de una vez (en la web, al abrir cada pestaña)
        const entries = await Promise.all(
          RECIPIENT_KEYS.filter((key) => types[key]).map(async (key) => {
            try {
              return [key, await loadRecipientOptions(NotificationTypesService, types, key)]
            } catch {
              toast.error(`No se pudo cargar ${RECIPIENT_TITLES[key].toLowerCase()}`)
              return [key, []]
            }
          }),
        )
        if (!active) return
        const options = Object.fromEntries(entries)
        setRecipientOptions(options)
        setSelected(
          Object.fromEntries(
            Object.entries(initial).map(([key, ids]) => {
              const available = (options[key] ?? []).map((option) => String(option.value))
              return [key, ids.filter((id) => available.includes(String(id)))]
            }),
          ),
        )
      } catch (failure) {
        if (!active) return
        toast.error(failure?.error?.message ?? failure?.message ?? 'No se pudieron cargar los datos')
        router.back()
        return
      }
      setLoading(false)
    }
    load()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventKey, alertId])

  const triggers = event?.settings?.triggers ?? []
  const trigger = triggers.find((item) => item.key === triggerKey)
  const triggerParameters = isCreate ? (trigger?.parameters ?? []) : (alert?.trigger?.parameters ?? [])
  const variables = useMemo(() => (isCreate ? [...(event?.settings?.variables ?? []), ...(trigger?.variables ?? [])] : (alert?.settings?.variables ?? [])), [isCreate, event, trigger, alert])
  const fields = useMemo(() => fieldsOf(variables), [variables])
  const labels = useMemo(() => chipLabels(fields), [fields])
  const display = toDisplay(text, labels)
  const formatFor = (field) => varFormats[field.key] ?? defaultFormat(field, formats)

  // Variables usadas en el texto que admiten formato (fecha, número, entidad…)
  const usedFields = useMemo(() => {
    const keys = [...new Set([...text.matchAll(TOKEN)].map((match) => match[1]))]
    return keys.map((key) => fields.find((field) => field.key === key)).filter((field) => field && formatOptions(field, formats).length > 0)
  }, [text, fields, formats])

  const errorsOf = (prefix) =>
    Object.keys(errors)
      .filter((key) => key === prefix || key.startsWith(`${prefix}.`))
      .flatMap((key) => [].concat(errors[key] ?? []))
  const dropError = (...prefixes) => setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !prefixes.some((prefix) => key === prefix || key.startsWith(`${prefix}.`)))))

  const changeTrigger = (key) => {
    const next = triggers.find((item) => item.key === key)
    setTriggerKey(key)
    setConditionValues({})
    setParameterValues(Object.fromEntries((next?.parameters ?? []).map((parameter) => [parameter.key, String(parameter.default ?? '')])))
    setTouched(true)
    dropError('settings.trigger', 'settings.conditions')
  }

  const changeText = (typed) => {
    // Borrar parte de una variable borra la variable completa
    const whole = deleteWholeChips(display, typed)
    const next = whole ? whole.text : typed
    if (whole) {
      setSelection({ start: whole.cursor, end: whole.cursor })
      setForceSelection(true)
    }
    setText(toRaw(next, labels))
    setTouched(true)
    dropError('settings.message')
  }

  const insertVariable = (field) => {
    const token = `«${labels.byKey[field.key] ?? field.label}» `
    const start = Math.min(selection.start, display.length)
    const end = Math.min(selection.end, display.length)
    const position = start + token.length
    setText(toRaw(`${display.slice(0, start)}${token}${display.slice(end)}`, labels))
    setSelection({ start: position, end: position })
    setForceSelection(true)
    setTouched(true)
    dropError('settings.message')
    const format = defaultFormat(field, formats)
    if (format !== null && varFormats[field.key] === undefined) setVarFormats((current) => ({ ...current, [field.key]: format }))
  }

  const changeColor = (next) => {
    setColor(next)
    dropError('settings.color')
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: isCreate ? 'Crear alerta' : 'Guardar configuración',
      message: isCreate ? 'Se creará la alerta' : 'Se guardará la configuración de',
      emphasis: isCreate ? name || 'sin nombre' : alert?.name,
      question: '¿Deseas continuar?',
      confirmText: isCreate ? 'Sí, crear' : 'Sí, guardar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }

    const effective = Object.fromEntries(fields.map((field) => [field.key, formatFor(field)]))
    const message = isCreate || touched ? textToHtml(text, fields, effective) : originalHtml
    const settings = {
      ...(isCreate
        ? {
            event: event.settings.key,
            trigger: triggerKey,
            conditions: Object.entries(conditionValues)
              .filter(([, value]) => value)
              .map(([field, value]) => ({ field, operator: '=', value })),
          }
        : {}),
      icon,
      color,
      title,
      message,
      ...(triggerParameters.length ? { parameters: Object.fromEntries(triggerParameters.map((parameter) => [parameter.key, Number(parameterValues[parameter.key] || 0)])) } : {}),
      recipients: recipientsPayload(selected, modelTypes, byProcessOf),
    }

    setSaving(true)
    try {
      const response = isCreate ? await NotificationTypesService.store({ name, settings }) : await NotificationTypesService.update(alert.id, { settings })
      toast.success(response?.message ?? (isCreate ? 'Alerta creada' : 'Configuración guardada'))
      router.back()
    } catch (failure) {
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(failure)) {
        setSaving(false)
        toast.info(noChangesMessage(failure))
        return
      }
      if (failure?.errors) {
        setErrors(failure.errors)
        toast.error(failure.message ?? 'Error de validación.')
      } else {
        toast.error(failure?.error?.message ?? failure?.message ?? 'No se pudo guardar')
      }
      setSaving(false)
    }
  }

  const accent = colorOf(color)
  const previewText = previewMessage(text, fields)
  const recipientErrors = [...new Set(errorsOf('settings.recipients'))]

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
            <Section number={1} title="Datos generales" styles={styles}>
              {isCreate ? (
                <View style={styles.tag}>
                  <Text style={styles.tagText}>{event.settings.label}</Text>
                </View>
              ) : null}
              {isCreate ? (
                <>
                  <SelectField
                    icon="zap"
                    label="Disparador"
                    required
                    value={triggerKey || null}
                    onChange={changeTrigger}
                    options={triggers.map((item) => ({ value: item.key, label: item.label }))}
                    placeholder="Seleccione un disparador"
                    errors={errorsOf('settings.trigger')}
                  />
                  {(trigger?.fields ?? []).map((field) => (
                    <SelectField
                      key={field.key}
                      icon="filter"
                      label={field.label}
                      required
                      value={conditionValues[field.key] ?? null}
                      onChange={(value) => {
                        setConditionValues((current) => ({ ...current, [field.key]: value ?? '' }))
                        dropError('settings.conditions', 'settings.trigger')
                      }}
                      options={(field.options ?? []).map((option) => ({ value: option.value ?? option, label: option.label ?? option }))}
                      placeholder="Seleccione una opción"
                      errors={errorsOf('settings.conditions')}
                    />
                  ))}
                </>
              ) : null}
              {triggerParameters.map((parameter) => (
                <InputField
                  key={parameter.key}
                  icon="hash"
                  label={parameter.label}
                  required
                  value={String(parameterValues[parameter.key] ?? '')}
                  onChangeText={(next) => {
                    setParameterValues((current) => ({ ...current, [parameter.key]: next.replace(/[^0-9]/g, '') }))
                    dropError(`settings.parameters.${parameter.key}`, 'settings.trigger')
                  }}
                  keyboardType="number-pad"
                  placeholder={String(parameter.min ?? 1)}
                  errors={errorsOf(`settings.parameters.${parameter.key}`)}
                />
              ))}
              <InputField
                icon="type"
                label={isCreate ? 'Nombre de la alerta' : 'Notificación'}
                required={isCreate}
                upper
                value={isCreate ? name : (alert?.name ?? '')}
                editable={isCreate}
                onChangeText={(next) => {
                  setName(next)
                  dropError('name')
                }}
                placeholder="Nombre de la alerta"
                errors={errorsOf('name')}
              />
              <InputField
                icon="message-square"
                label="Título"
                required
                value={title}
                onChangeText={(next) => {
                  setTitle(next)
                  dropError('settings.title')
                }}
                autoCapitalize="sentences"
                placeholder="Título de la notificación"
                errors={errorsOf('settings.title')}
              />
              <View style={styles.group}>
                <FieldLabel icon="star" label="Ícono" required />
                <Pressable style={[styles.iconButton, errorsOf('settings.icon').length > 0 && styles.iconInvalid]} onPress={() => setIconOpen(true)} accessibilityRole="button">
                  <View style={[styles.tile, { backgroundColor: `${accent}22` }]}>
                    <NavIcon name={icon} size={18} color={accent} />
                  </View>
                  <Text style={styles.iconText} numberOfLines={1}>
                    {icon.replace(/^Fa/, '')}
                  </Text>
                  <Feather name="chevron-down" size={16} color={theme.gray500} />
                </Pressable>
                <Feedback messages={errorsOf('settings.icon')} styles={styles} theme={theme} />
              </View>
              <ColorField label="Color" required hint="" value={color} onChange={changeColor} errors={errorsOf('settings.color')} />
            </Section>

            <Section number={2} title="Mensaje" styles={styles}>
              {!isCreate && rich && !touched ? (
                <View style={styles.note}>
                  <Feather name="info" size={16} color={theme.navyText} />
                  <Text style={styles.noteText}>Este mensaje tiene formato de la web (negrita, listas o colores). Se conserva mientras no lo edites aquí; si lo editas, se guarda como texto con variables.</Text>
                </View>
              ) : null}
              <InputField
                icon="align-left"
                label="Mensaje"
                required
                multiline
                value={display}
                onChangeText={changeText}
                onSelectionChange={(selectionEvent) => {
                  setSelection(selectionEvent.nativeEvent.selection)
                  if (forceSelection) setForceSelection(false)
                }}
                selection={forceSelection ? selection : undefined}
                autoCapitalize="sentences"
                placeholder="Escribe el mensaje. Toca una variable para insertarla donde está el cursor."
                errors={errorsOf('settings.message')}
                style={{ minHeight: 110, textAlignVertical: 'top' }}
              />
              <View style={styles.vars}>
                <Text style={styles.varsTitle}>Variables</Text>
                {variables.length === 0 ? <Text style={styles.empty}>Elige primero el disparador para ver sus variables.</Text> : null}
                {variables.map((variable, index) => (
                  <View key={`${variable.label}-${index}`} style={styles.varCard}>
                    <Pressable style={styles.varHead} onPress={() => setOpenVar(openVar === index ? null : index)} accessibilityRole="button">
                      <Text style={styles.varHeadText}>{variable.label}</Text>
                      <Feather name={openVar === index ? 'chevron-up' : 'chevron-down'} size={16} color={theme.gray500} />
                    </Pressable>
                    {openVar === index ? (
                      <View style={styles.varBody}>
                        {(variable.groups ?? []).map((group) => (
                          <View key={group.title}>
                            <Text style={styles.chipLabel}>{group.title}</Text>
                            <View style={styles.chips}>
                              {(group.fields ?? []).map((field) => (
                                <Pressable key={field.key} style={styles.chip} onPress={() => insertVariable(field)} accessibilityRole="button" accessibilityLabel={`Insertar ${field.label}`}>
                                  <Text style={styles.chipText}>{field.label}</Text>
                                </Pressable>
                              ))}
                            </View>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
              {usedFields.map((field) => (
                <SelectField
                  key={field.key}
                  icon="sliders"
                  label={`Formato de ${field.label}`}
                  value={formatFor(field)}
                  onChange={(value) => {
                    setVarFormats((current) => ({ ...current, [field.key]: value ?? '' }))
                    setTouched(true)
                  }}
                  options={formatOptions(field, formats)}
                />
              ))}
            </Section>

            <Section number={3} title="Destinatarios" styles={styles}>
              {RECIPIENT_KEYS.filter((key) => modelTypes[key]).map((key) => (
                <MultiSelectField
                  key={key}
                  icon={key === 'user' ? 'user' : key === 'permission' ? 'shield' : key === 'position' ? 'briefcase' : 'layers'}
                  label={RECIPIENT_TITLES[key]}
                  value={selected[key] ?? []}
                  onChange={(next) => {
                    setSelected((current) => ({ ...current, [key]: next }))
                    dropError('settings.recipients')
                  }}
                  options={recipientOptions[key] ?? []}
                  placeholder={`Agregar ${RECIPIENT_TITLES[key].toLowerCase()}`}
                />
              ))}
              <Feedback messages={recipientErrors} styles={styles} theme={theme} />
            </Section>

            <Section number={4} title="Vista previa" styles={styles}>
              <View style={styles.toast}>
                <View style={[styles.tile, { backgroundColor: `${accent}22` }]}>
                  <NavIcon name={icon} size={18} color={accent} />
                </View>
                <View style={styles.toastBody}>
                  <Text style={styles.toastTitle} numberOfLines={2}>
                    {title || 'Título'}
                  </Text>
                  <Text style={styles.toastText} numberOfLines={4}>
                    {previewParts(text || (!isCreate && !touched ? htmlToText(originalHtml).text : ''), labels).map((part, index) =>
                      part.chip ? (
                        <Text key={index} style={styles.chipInline}>
                          {` ${part.text} `}
                        </Text>
                      ) : (
                        part.text
                      ),
                    )}
                    {!previewText && !(!isCreate && !touched) ? 'Mensaje' : ''}
                  </Text>
                  <Text style={styles.toastTime}>ahora</Text>
                </View>
              </View>
            </Section>
          </>
        )}
      </FormScroll>
      {loading ? null : (
        <FormFooter style={styles.footer}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </FormFooter>
      )}
      <IconSheet visible={iconOpen} onClose={() => setIconOpen(false)} value={icon} color={color} onSelect={(next) => {
        setIcon(next)
        dropError('settings.icon')
      }} />
    </FormScreen>
  )
}

export default AlertForm
