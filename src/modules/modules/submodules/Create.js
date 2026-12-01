import { useState } from 'react'
import FormGate from '../../../components/FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../../context/ConfirmContext'
import { useToast } from '../../../context/ToastContext'
import { usePageAction } from '../../../context/ChromeContext'
import SubmodulesService from '../../../services/submodules.service'
import useOptions from '../../../hooks/useOptions'
import { useDirty } from '../../../hooks/useDiscardGuard'
import { faIconNames } from '../../../utils/icons'
import { requiredErrors } from '../../../utils/required'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import Button from '../../../components/Button'
import NavIcon from '../../../components/NavIcon'
import FormScreen, { FormFooter, FormScroll } from '../../../components/FormScreen'
import { InputField, SelectField } from '../../../components/forms'
import { cardShadow, radius } from '../../../theme/layout'

/**
 * Crear un submódulo de módulo (Create.js de la web). Lo que se escribe pasa a como se escribe (sin pasar a mayúsculas).
 * Primero revisa los obligatorios (sin preguntar si faltan), luego pide confirmación y, si el backend responde 422, muestra
 * cada error debajo de su campo. Salir con datos escritos pide confirmación (FormScreen `dirty`).
 *
 * @param {string|number} props.parentId - Id del padre (se envía como module_id)
 * @param {string} [props.parentLabel] - "Módulo: NOMBRE" (se muestra arriba del formulario)
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, gap: 12 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.tints.blue.bg, borderRadius: radius.input, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.tints.blue.fg },
})

// Límites del backend
const BASE_NAME_MAX = 18
const TEXT_MAX = 255
const REQUIRED_KEYS = ['name', 'icon', 'url', 'permission_id']
const iconOptions = faIconNames().map((name) => ({ label: name, value: name }))
const permissionIdOptions = { url: '/authorization/roles/all', listKey: 'roles', flatten: 'permissions', label: (permission) => `${permission.title ?? permission.name} (${permission.name})` }

const EMPTY_VALUES = { name: '', icon: '', url: '', permission_id: null }

const SubmodulesCreateContent = ({ parentId, parentLabel }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { options: permissionIdList } = useOptions(permissionIdOptions)
  const [values, setValues] = useState(EMPTY_VALUES)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const dirty = useDirty(values, true)

  usePageAction('Crear Submódulo')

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
    const ok = await confirm({
      icon: 'question',
      title: 'Crear Submódulo',
      message: 'Se guardará la información de submódulo en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      const payload = structuredClone(values)
      payload.module_id = Number(parentId)
      const response = await SubmodulesService.store(payload)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      // Se libera el botón antes de mostrar los errores (el estado "ocupado" no queda pegado tras un 422)
      setSaving(false)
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
      </FormScroll>
      <FormFooter>
        <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
      </FormFooter>
    </FormScreen>
  )
}

const SubmodulesCreate = (props) => (
  <FormGate>
    <SubmodulesCreateContent {...props} />
  </FormGate>
)

export default SubmodulesCreate
