import { useEffect, useState } from 'react'
import FormGate, { useGateTask } from '../../../components/FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../../context/ConfirmContext'
import { useToast } from '../../../context/ToastContext'
import { usePageAction } from '../../../context/ChromeContext'
import SubmodulesService from '../../../services/submodules.service'
import useOptions from '../../../hooks/useOptions'
import { useDirty } from '../../../hooks/useDiscardGuard'
import useChangedFields from '../../../hooks/useChangedFields'
import { isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../../utils/changedFields'
import { faIconNames } from '../../../utils/icons'
import { requiredErrors } from '../../../utils/required'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import Button from '../../../components/Button'
import NavIcon from '../../../components/NavIcon'
import FormScreen, { FormFooter, FormScroll } from '../../../components/FormScreen'
import { InputField, SelectField } from '../../../components/forms'
import { cardShadow, radius } from '../../../theme/layout'
import Spinner from '../../../components/Spinner'

/**
 * Editar un submódulo de módulo (Edit.js de la web). Lo que se escribe pasa a como se escribe (sin pasar a mayúsculas).
 * Primero revisa los obligatorios (sin preguntar si faltan), luego pide confirmación y, si el backend responde 422, muestra
 * cada error debajo de su campo. Salir con datos escritos pide confirmación (FormScreen `dirty`).
 *
 * @param {string|number} props.id - Submódulo a editar
 * @param {string|number} props.parentId - Id del padre (al editar ya no se envía module_id: el registro conserva su padre)
 * @param {string} [props.parentLabel] - "Módulo: NOMBRE" (se muestra arriba del formulario)
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, gap: 12 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.tints.blue.bg, borderRadius: radius.input, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.tints.blue.fg },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
})

// Límites del backend
const BASE_NAME_MAX = 18
const TEXT_MAX = 255
const ITEM_KEY = 'submodule'
const REQUIRED_KEYS = ['name', 'icon', 'url', 'permission_id']
const iconOptions = faIconNames().map((name) => ({ label: name, value: name }))
const permissionIdOptions = { url: '/authorization/roles/all', listKey: 'roles', flatten: 'permissions', label: (permission) => `${permission.title ?? permission.name} (${permission.name})` }

const EMPTY_VALUES = { name: '', icon: '', url: '', permission_id: null }

const SubmodulesEditContent = ({ id, parentLabel }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { options: permissionIdList } = useOptions(permissionIdOptions)
  const [values, setValues] = useState(EMPTY_VALUES)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)
  const dirty = useDirty(values, !loading)
  const changes = useChangedFields(values, !loading)

  usePageAction('Editar Submódulo')

  useEffect(() => {
    let active = true
    SubmodulesService
      .find(id)
      .then((response) => {
        if (!active) return
        const record = response.data?.[ITEM_KEY] ?? {}
        const next = { name: record.name ?? '' }
        next.icon = String(record.icon ?? '').slice(0, 255)
        next.url = String(record.url ?? '').slice(0, 255)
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
    const missing = requiredErrors(values, REQUIRED_KEYS, (object, key) => object[key])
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
      title: 'Editar Submódulo',
      message: 'Se guardará la nueva información de submódulo en el sistema.',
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
      const response = await SubmodulesService.update(id, payload)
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
            {parentLabel ? (
              <View style={styles.parent}>
                <Feather name="corner-down-right" size={16} color={theme.navyText} />
                <Text style={styles.parentText}>{parentLabel}</Text>
              </View>
            ) : null}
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
              <InputField
                icon="link"
                label="URL"
                errors={errors['url']}
                required
                prefix="/"
                value={String(values.url ?? '').replace(/^[/]+/, '')}
                onChangeText={(text) => set('url', text.replace(/^[/]+/, '') ? `/${text.replace(/^[/]+/, '')}` : '')}
                maxLength={TEXT_MAX}
                placeholder="areas"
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

const SubmodulesEdit = (props) => (
  <FormGate>
    <SubmodulesEditContent {...props} />
  </FormGate>
)

export default SubmodulesEdit
