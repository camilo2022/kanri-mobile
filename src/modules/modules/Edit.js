import { useEffect, useState } from 'react'
import FormGate, { useGateTask } from '../../components/FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import ModulesService from '../../services/modules.service'
import { useDirty } from '../../hooks/useDiscardGuard'
import useChangedFields from '../../hooks/useChangedFields'
import { isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'
import { faIconNames } from '../../utils/icons'
import { requiredErrors } from '../../utils/required'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import NavIcon from '../../components/NavIcon'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { InputField, SelectField, SwitchField } from '../../components/forms'
import useOptions from '../../hooks/useOptions'
import { cardShadow, radius } from '../../theme/layout'
import Spinner from '../../components/Spinner'

/**
 * Editar un módulo (Edit.js de la web). Lo que se escribe pasa a como se escribe (sin pasar a mayúsculas).
 * Primero revisa los obligatorios (sin preguntar si faltan), luego pide confirmación y, si el backend responde 422, muestra
 * cada error debajo de su campo. Salir con datos escritos pide confirmación (FormScreen `dirty`).
 *
 * @param {string|number} props.id - Módulo a editar
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, gap: 12 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
})

// Límites del backend
const BASE_NAME_MAX = 18
const ITEM_KEY = 'module'
const TEXT_MAX = 40
const permissionIdOptions = { url: '/authorization/roles/all', listKey: 'roles', flatten: 'permissions', label: (permission) => `${permission.title ?? permission.name} (${permission.name})` }
const iconOptions = faIconNames().map((name) => ({ label: name, value: name }))

const EMPTY_VALUES = { name: '', icon: '', has_submodules: true, url: '', permission_id: null }

const ModulesEditContent = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { options: permissionIdList } = useOptions(permissionIdOptions)
  const [values, setValues] = useState(EMPTY_VALUES)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)
  const dirty = useDirty(values, !loading)
  const changes = useChangedFields(values, !loading)

  usePageAction('Editar Módulo')

  useEffect(() => {
    let active = true
    ModulesService
      .find(id)
      .then((response) => {
        if (!active) return
        const record = response.data?.[ITEM_KEY] ?? {}
        const next = { name: record.name ?? '' }
        next.icon = String(record.icon ?? '').slice(0, 255)
        next.has_submodules = record.has_submodules !== false
        next.url = String(record.url ?? '')
        next.permission_id = record.permission?.id ?? record.permission_id ?? null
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
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  const save = async () => {
    if (saving) return
    const missing = requiredErrors(values, values.has_submodules ? ['name', 'icon'] : ['name', 'icon', 'url', 'permission_id'], (object, key) => object[key])
    if (Object.keys(missing).length) {
      setErrors((current) => ({ ...current, ...missing }))
      toast.error('Completa los campos obligatorios.')
      return
    }
    // Solo se manda lo que cambió; si no cambió nada, se avisa y no se llama
    const payload = changes(values)
    if (isEmpty(payload)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: 'Editar Módulo',
      message: 'Se guardará la nueva información de módulo en el sistema.',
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
      const response = await ModulesService.update(id, payload)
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
            <View style={styles.card}>
              <InputField
                icon="type"
                label="Nombre"
                required
                value={values.name}
                onChangeText={(text) => set('name', text)}
                errors={errors.name}
                placeholder="Nombre"
                maxLength={BASE_NAME_MAX}
                returnKeyType="done"
                submitBehavior="blurAndSubmit"
                blurOnSubmit
              />
              <Text style={styles.hint}>Máximo 18 letras y espacios</Text>
              <SelectField
                icon="star"
                label="Ícono"
                errors={errors['icon']}
                required
                options={iconOptions}
                value={values.icon}
                onChange={(next) => set('icon', next)}
                placeholder="Elige un ícono"
                renderIcon={(name, color) => <NavIcon name={name} size={16} color={color} />}
              />
              <SwitchField
                icon="layers"
                label="¿Tiene submódulos?"
                errors={errors['has_submodules']}
                value={values.has_submodules}
                onValueChange={(next) => setValues((current) => ({ ...current, has_submodules: next, ...(next ? { url: '', permission_id: null } : {}) }))}
              />
              {values.has_submodules ? null : (
                <>
                  <InputField
                    icon="link"
                    label="URL"
                    errors={errors['url']}
                    required
                    prefix="/"
                    value={String(values.url ?? '').replace(/^[/]+/, '')}
                    onChangeText={(text) => set('url', text.replace(/^[/]+/, '') ? `/${text.replace(/^[/]+/, '')}` : '')}
                    maxLength={TEXT_MAX}
                    placeholder="tipos_bota"
                  />
                  <SelectField
                    icon="lock"
                    label="Permiso"
                    errors={errors['permission_id']}
                    required
                    options={permissionIdList}
                    value={values.permission_id}
                    onChange={(next) => set('permission_id', next)}
                  />
                </>
              )}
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

const ModulesEdit = (props) => (
  <FormGate>
    <ModulesEditContent {...props} />
  </FormGate>
)

export default ModulesEdit
