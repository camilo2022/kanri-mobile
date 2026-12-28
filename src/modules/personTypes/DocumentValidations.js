import { useCallback, useEffect, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import api, { toApiError } from '../../api/api'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { createCrudService } from '../../services/crud.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import Button from '../../components/Button'
import Fab from '../../components/Fab'
import { InputField } from '../../components/forms'
import Spinner from '../../components/Spinner'
import StatusPill from '../../components/StatusPill'
import { CATALOGS } from '../catalogs'
import { open } from '../../navigation/params'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'
import { isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'
import { REQUIRED_MESSAGE, requiredErrors } from '../../utils/required'
import MoreDots from '../../components/MoreDots'

/**
 * Reglas de validación de un tipo de documento (personTypes/documentTypes/Settings.js de la web). Cada regla es
 * una expresión regular con su mensaje y vive dentro de `settings.validations` del tipo de documento. Como en la
 * web, cada cambio manda la lista completa a `PUT .../settings/{id}` (el backend reemplaza `settings`).
 *
 * Se abre desde la hoja del tipo de documento con "Visualizar" (ruta /person_types/children/view, con id y childId por memoria).
 */
const config = CATALOGS.person_types.children
const documentTypes = createCrudService(config.base)
const PERM = `${config.perm}settings`

// Guarda la lista completa de reglas, conservando las demás claves de `settings`
const saveValidations = async (documentType, validations) => {
  try {
    const response = await api.put(`${config.base}/settings/${documentType.id}`, {
      settings: { ...(documentType.settings ?? {}), validations },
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

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.infoSoft, borderRadius: 12, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 14, ...cardShadow },
  rowInactive: { opacity: 0.6 },
  badge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  badgeText: { fontFamily: font.montserratBold, fontSize: 14, color: t.navyText },
  body: { flex: 1, gap: 2 },
  regex: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  message: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  side: { alignItems: 'flex-end', gap: 6 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
  form: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
})

/**
 * Lista de reglas de un tipo de documento. Tocar una regla abre la hoja con Editar y Desactivar/Activar.
 *
 * @param {string|number} personTypeId - Tipo de persona (padre del tipo de documento)
 * @param {string|number} documentTypeId - Tipo de documento
 */
export const DocumentValidationsScreen = ({ personTypeId, documentTypeId }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()

  const [documentType, setDocumentType] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [selected, setSelected] = useState(null)

  usePageAction('Reglas de validación')

  const load = useCallback(async () => {
    try {
      const response = await documentTypes.find(documentTypeId)
      setDocumentType(response.data?.[config.itemKey] ?? null)
    } catch (error) {
      toast.error(error?.error?.message ?? 'No se pudo cargar el tipo de documento')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentTypeId])

  // Se recarga al volver del formulario de una regla
  useFocusEffect(
    useCallback(() => {
      load()
    }, [load]),
  )

  const validations = documentType?.settings?.validations ?? []

  const setDeleted = async (rule) => {
    const active = !rule.deleted_at
    const ok = await confirm({
      icon: 'warning',
      title: `${active ? 'Desactivar' : 'Activar'} Validación`,
      message: `Estás a punto de ${active ? 'desactivar' : 'activar'} la validación`,
      emphasis: rule.message,
      question: '¿Deseas continuar?',
      confirmText: `Sí, ${active ? 'desactivar' : 'activar'}`,
      cancelText: 'No, cancelar',
      danger: active,
      success: !active,
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    try {
      const now = new Date().toISOString()
      const next = validations.map((item) => (String(item.id) === String(rule.id) ? { ...item, deleted_at: active ? now : null } : item))
      const response = await saveValidations(documentType, next)
      toast.success(response.message ?? 'Validación actualizada')
      load()
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo completar la acción')
    }
  }

  const actionsFor = (rule) => {
    const inactive = !!rule.deleted_at
    return [
      {
        icon: 'edit-2',
        label: 'Editar',
        disabled: inactive || !can(PERM),
        onPress: () => open(router, '/person_types/children/validations/edit', { id: personTypeId, childId: documentTypeId, grandChildId: rule.id }),
      },
      inactive
        ? { icon: 'rotate-ccw', label: 'Activar validación', success: true, disabled: !can(PERM), onPress: () => setDeleted(rule) }
        : { icon: 'trash-2', label: 'Desactivar validación', danger: true, disabled: !can(PERM), onPress: () => setDeleted(rule) },
    ]
  }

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
        <View style={styles.parent}>
          <Feather name="corner-down-right" size={16} color={theme.navyText} />
          <Text style={styles.parentText}>Tipo de Documento: {documentType?.name ?? `#${documentTypeId}`}</Text>
        </View>

        {loading ? (
          <View style={styles.center}>
            <Spinner screen>
              <Text style={styles.centerText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <>
            <Text style={styles.count}>
              {validations.length} {validations.length === 1 ? 'validación' : 'validaciones'}
            </Text>
            {validations.length === 0 ? (
              <View style={styles.center}>
                <Feather name="inbox" size={40} color={theme.gray400} />
                <Text style={styles.emptyText}>No hay validaciones registradas</Text>
              </View>
            ) : (
              validations.map((rule) => {
                const inactive = !!rule.deleted_at
                return (
                  <Pressable key={rule.id} style={[styles.row, inactive && styles.rowInactive]} onPress={() => setSelected(rule)}>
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
                  </Pressable>
                )
              })
            )}
          </>
        )}
      </ScrollView>

      {can(PERM) ? <Fab label="Agregar validación" onPress={() => open(router, '/person_types/children/validations/create', { id: personTypeId, childId: documentTypeId })} /> : null}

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
 * Crear o editar una regla de validación (Create y Edit de la web: expresión regular y mensaje de error).
 *
 * @param {string|number} documentTypeId
 * @param {string|number} [ruleId] - Si viene, es edición (el id de la regla dentro de settings.validations)
 */
export const DocumentValidationForm = ({ documentTypeId, ruleId }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const editing = ruleId !== undefined && ruleId !== null

  const [documentType, setDocumentType] = useState(null)
  const [values, setValues] = useState({ regex: '', message: '' })
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)

  usePageAction(`${editing ? 'Editar' : 'Nueva'} Validación`)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const response = await documentTypes.find(documentTypeId)
        const type = response.data?.[config.itemKey] ?? null
        if (!active) return
        setDocumentType(type)
        if (editing) {
          const rule = (type?.settings?.validations ?? []).find((item) => String(item.id) === String(ruleId))
          if (!rule) throw { error: { message: 'La validación no existe.' } }
          setValues({ regex: rule.regex ?? '', message: rule.message ?? '' })
        }
      } catch (error) {
        if (!active) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudieron cargar los datos')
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
  }, [documentTypeId, ruleId])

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
      message: 'Se guardará la información de la validación en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: editing ? 'Sí, actualizar' : 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    const current = documentType?.settings?.validations ?? []
    const now = new Date().toISOString()
    const next = editing
      ? current.map((item) => (String(item.id) === String(ruleId) ? { ...item, regex: values.regex, message: values.message, updated_at: now } : item))
      : [...current, { id: nextId(current), regex: values.regex, message: values.message, created_at: now }]
    try {
      const response = await saveValidations(documentType, next)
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
              <InputField
                icon="terminal"
                label="Expresión regular (regex)"
                required
                value={values.regex}
                onChangeText={(text) => set('regex', text)}
                errors={errors.regex}
                placeholder="Ej: /^[0-9]{6,10}$/"
              />
              <Text style={styles.hint}>Se escribe tal cual y entre barras (/…/), sin pasarla a mayúsculas.</Text>
              <InputField
                icon="message-square"
                label="Mensaje de error"
                required
                value={values.message}
                onChangeText={(text) => set('message', text)}
                errors={errors.message}
                placeholder="Ej: Debe tener entre 6 y 10 números"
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
