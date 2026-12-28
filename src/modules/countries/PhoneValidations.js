import { useCallback, useEffect, useState } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import api, { toApiError } from '../../api/api'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, size, NAV_SPACE } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import Fab from '../../components/Fab'
import { InputField } from '../../components/forms'
import PressableScale from '../../components/PressableScale'
import Reveal from '../../components/Reveal'
import Spinner from '../../components/Spinner'
import StatusPill from '../../components/StatusPill'
import { CATALOGS } from '../catalogs'
import { open } from '../../navigation/params'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'
import { isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'
import { REQUIRED_MESSAGE, requiredErrors } from '../../utils/required'
import { flagEmoji } from '../../utils/countryFlag'
import MoreDots from '../../components/MoreDots'

/**
 * Validaciones del teléfono de un país (countries/Settings.js de la web, permiso locations.countries.settings).
 * Cada regla es una expresión regular con su mensaje y vive en `settings.validations` del país; con ellas el backend
 * valida el teléfono de las personas y proveedores de ese país (un país sin reglas activas no se puede usar).
 * Igual que la web, cada cambio manda la lista completa a PUT /locations/countries/settings/{id} (el backend reemplaza
 * `settings`) y desactivar es poner `deleted_at` en la regla.
 *
 * La API de países no tiene `find`: el país se busca en GET /locations/countries/all (por su código ISO2 cuando llega,
 * que filtra a muy pocos, o en la lista completa).
 *
 * Se abre desde la hoja de acciones del país ("Validaciones del teléfono", ruta /countries/settings con `id` e `iso2`
 * por memoria). Crear y editar una regla: /countries/validations/create y /countries/validations/edit.
 */
const config = CATALOGS.countries
const PERM = config.settingsAction.perm

const findCountry = async (id, iso2) => {
  try {
    const search = async (params) => {
      const response = await api.get(`${config.base}/all`, { params })
      return (response.data?.data?.[config.listKey] ?? []).find((item) => String(item.id) === String(id)) ?? null
    }
    const country = (iso2 ? await search({ search: iso2 }) : null) ?? (await search({}))
    if (!country) throw { error: { message: 'El país no existe.' } }
    return country
  } catch (error) {
    throw error?.error ? error : toApiError(error)
  }
}

// Guarda la lista completa de reglas, conservando las demás claves de `settings`
const saveValidations = async (country, validations) => {
  try {
    const response = await api.put(`${config.base}/settings/${country.id}`, {
      settings: { ...(country.settings ?? {}), validations },
    })
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

// El primer id libre, contando también las reglas desactivadas (como la web)
const nextId = (validations) => {
  const used = new Set(validations.map((item) => Number(item.id)))
  let id = 1
  while (used.has(id)) id += 1
  return id
}

// Errores del backend para un campo de cada regla: 'settings.validations.3.regex' → 'regex'
const ruleErrors = (errors, field) =>
  Object.keys(errors)
    .filter((key) => key.endsWith(`.${field}`))
    .flatMap((key) => [].concat(errors[key] ?? []))

const phoneCode = (country) => (country?.phone_code ? `+${country.phone_code}` : '—')

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.tints.blue.bg, borderRadius: radius.input, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.tints.blue.fg },
  parentFlag: { fontSize: 20, lineHeight: 24 },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  rowInactive: { opacity: 0.6 },
  badge: { width: size.iconBox, height: size.iconBox, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tints.blue.bg },
  badgeText: { fontFamily: font.montserratBold, fontSize: 14, color: t.tints.blue.fg },
  body: { flex: 1, gap: 2 },
  regex: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  message: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  side: { alignItems: 'flex-end', gap: 6 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
  form: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
})

/**
 * Lista de reglas del país. Tocar una regla abre la hoja con Editar y Desactivar/Activar; el botón "+" agrega una.
 *
 * @param {string|number} countryId
 * @param {string} [iso2] - Código del país (solo para encontrarlo rápido)
 */
export const PhoneValidationsScreen = ({ countryId, iso2 }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()

  const [country, setCountry] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [selected, setSelected] = useState(null)

  usePageAction('Validaciones del teléfono')

  const load = useCallback(async () => {
    try {
      setCountry(await findCountry(countryId, iso2))
      setError(null)
    } catch (caught) {
      setError(caught)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [countryId, iso2])

  // Se recarga al volver del formulario de una regla
  useFocusEffect(
    useCallback(() => {
      load()
    }, [load]),
  )

  const validations = country?.settings?.validations ?? []
  const active = validations.filter((rule) => !rule.deleted_at).length

  const setDeleted = async (rule) => {
    const activating = !!rule.deleted_at
    const verb = activating ? 'activar' : 'desactivar'
    const ok = await confirm({
      icon: 'warning',
      title: `${activating ? 'Activar' : 'Desactivar'} Validación`,
      message: `Estás a punto de ${verb} la validación`,
      emphasis: rule.message,
      question: '¿Deseas continuar?',
      confirmText: `Sí, ${verb}`,
      cancelText: 'No, cancelar',
      danger: !activating,
      success: activating,
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    try {
      const now = new Date().toISOString()
      const next = validations.map((item) => (String(item.id) === String(rule.id) ? { ...item, deleted_at: activating ? null : now } : item))
      const response = await saveValidations(country, next)
      toast.success(response.message ?? 'Validación actualizada')
      load()
    } catch (caught) {
      toast.error(ruleErrors(caught.errors ?? {}, 'regex')[0] ?? caught?.error?.message ?? caught?.message ?? 'No se pudo completar la acción')
    }
  }

  const actionsFor = (rule) => {
    const inactive = !!rule.deleted_at
    return [
      {
        icon: 'edit-2',
        label: 'Editar',
        disabled: inactive || !can(PERM),
        onPress: () => open(router, '/countries/validations/edit', { id: countryId, iso2, ruleId: rule.id }),
      },
      inactive
        ? { icon: 'rotate-ccw', label: 'Activar validación', success: true, disabled: !can(PERM), onPress: () => setDeleted(rule) }
        : { icon: 'trash-2', label: 'Desactivar validación', danger: true, disabled: !can(PERM), onPress: () => setDeleted(rule) },
    ]
  }

  if (error && !country) return <ErrorState error={error} onRetry={load} />

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              load()
            }}
          />
        }
      >
        {loading ? (
          <View style={styles.center}>
            <Spinner screen>
              <Text style={styles.centerText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <>
            {/* Información del país (nombre e indicativo), como la cabecera de la web */}
            <View style={styles.parent}>
              {flagEmoji(country?.iso2 ?? iso2) ? (
                <Text style={styles.parentFlag}>{flagEmoji(country?.iso2 ?? iso2)}</Text>
              ) : (
                <Feather name="globe" size={16} color={theme.tints.blue.fg} />
              )}
              <Text style={styles.parentText}>
                País: {country?.name ?? `#${countryId}`} · Indicativo {phoneCode(country)}
              </Text>
            </View>
            <Text style={styles.count}>
              {validations.length} {validations.length === 1 ? 'validación' : 'validaciones'} · {active} {active === 1 ? 'activa' : 'activas'}
            </Text>
            {validations.length === 0 ? (
              <EmptyState
                icon="phone"
                title="Sin reglas del teléfono"
                text="Agrega una validación: sin reglas activas no se puede registrar un teléfono de este país."
              />
            ) : (
              validations.map((rule, index) => {
                const inactive = !!rule.deleted_at
                return (
                  <Reveal key={rule.id} index={index}>
                    <PressableScale scaleTo={0.975} style={[styles.row, inactive && styles.rowInactive]} onPress={() => setSelected(rule)} accessibilityRole="button">
                      <View style={styles.badge}>
                        <Text style={styles.badgeText}>{rule.id}</Text>
                      </View>
                      <View style={styles.body}>
                        <Text style={styles.regex} numberOfLines={2}>
                          {rule.regex}
                        </Text>
                        <Text style={styles.message} numberOfLines={2}>
                          {rule.message}
                        </Text>
                      </View>
                      <View style={styles.side}>
                        {inactive ? <StatusPill label="Inactivo" tone="danger" /> : <MoreDots />}
                      </View>
                    </PressableScale>
                  </Reveal>
                )
              })
            )}
          </>
        )}
      </ScrollView>

      {can(PERM) && country ? <Fab label="Agregar validación" onPress={() => open(router, '/countries/validations/create', { id: countryId, iso2 })} /> : null}

      <ActionSheet
        visible={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.regex ?? ''}
        subtitle={`Validación #${selected?.id ?? ''}`}
        actions={selected ? actionsFor(selected) : []}
      />
    </View>
  )
}

/**
 * Crear o editar una regla del teléfono (formulario "Datos regla de validación" de la web: expresión regular y
 * mensaje de error).
 *
 * @param {string|number} countryId
 * @param {string} [iso2]
 * @param {string|number} [ruleId] - Si viene, es edición (id de la regla dentro de settings.validations)
 */
export const PhoneValidationForm = ({ countryId, iso2, ruleId }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const editing = ruleId !== undefined && ruleId !== null

  const [country, setCountry] = useState(null)
  const [values, setValues] = useState({ regex: '', message: '' })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)

  usePageAction(`${editing ? 'Editar' : 'Nueva'} Validación`)

  useEffect(() => {
    let active = true
    findCountry(countryId, iso2)
      .then((found) => {
        if (!active) return
        setCountry(found)
        if (editing) {
          const rule = (found.settings?.validations ?? []).find((item) => String(item.id) === String(ruleId))
          if (!rule) throw { error: { message: 'La validación no existe.' } }
          setValues({ regex: rule.regex ?? '', message: rule.message ?? '' })
        }
      })
      .catch((error) => {
        if (!active) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudieron cargar los datos')
        router.back()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countryId, iso2, ruleId])

  const set = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  const save = async () => {
    if (saving) return
    // Obligatorios ANTES de confirmar (antes pedía "¿Deseas continuar?" y luego marcaba los vacíos)
    const missing = requiredErrors(values, ['regex', 'message'])
    if (Object.keys(missing).length) {
      setErrors((current) => ({ ...current, ...missing }))
      toast.error('Completa los campos obligatorios.')
      return
    }
    if (editing && !dirty) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: `${editing ? 'Editar' : 'Crear'} Validación`,
      message: `Se ${editing ? 'actualizará' : 'guardará'} la información de la validación en el sistema.`,
      question: '¿Deseas continuar?',
      confirmText: editing ? 'Sí, actualizar' : 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    const current = country?.settings?.validations ?? []
    const now = new Date().toISOString()
    const next = editing
      ? current.map((item) => (String(item.id) === String(ruleId) ? { ...item, regex: values.regex, message: values.message, updated_at: now } : item))
      : [...current, { id: nextId(current), regex: values.regex, message: values.message, created_at: now, updated_at: null, deleted_at: null }]
    try {
      const response = await saveValidations(country, next)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      setSaving(false)
      // «Sin cambios» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        toast.info(noChangesMessage(error))
        return
      }
      if (error.errors) {
        // Un campo vacío muestra solo "Este campo es obligatorio." (no además "Debe ser una expresión regular válida.")
        const only = (list) => (list.includes(REQUIRED_MESSAGE) ? [REQUIRED_MESSAGE] : list)
        setErrors({ regex: only(ruleErrors(error.errors, 'regex')), message: only(ruleErrors(error.errors, 'message')) })
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar')
      }
    }
  }

  return (
    <FormScreen dirty={dirty && !saving}>
      <FormScroll contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.form}>
          {loading ? (
            <View style={styles.center}>
              <Spinner screen>
                <Text style={styles.centerText}>CARGANDO DATOS...</Text>
              </Spinner>
            </View>
          ) : (
            <>
              <InputField icon="globe" label="País" value={`${country?.name ?? ''} (${phoneCode(country)})`} editable={false} />
              <InputField
                icon="terminal"
                label="Expresión regular (regex)"
                required
                value={values.regex}
                onChangeText={(text) => set('regex', text)}
                errors={errors.regex}
                placeholder="Ej: /^3[0-9]{9}$/"
                autoCorrect={false}
                maxLength={255}
              />
              <Text style={styles.hint}>Se escribe tal cual, con sus delimitadores (/…/). Se valida contra el número sin el indicativo.</Text>
              <InputField
                icon="message-square"
                label="Mensaje de error"
                required
                value={values.message}
                onChangeText={(text) => set('message', text)}
                errors={errors.message}
                placeholder="Ej: El teléfono debe tener 10 dígitos y empezar por 3."
                maxLength={255}
              />
            </>
          )}
        </View>
      </FormScroll>
      {loading ? null : (
        <FormFooter style={styles.footer}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </FormFooter>
      )}
    </FormScreen>
  )
}
