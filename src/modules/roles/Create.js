import { useRef, useState } from 'react'
import FormGate from '../../components/FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import RolesService from '../../services/roles.service'
import { useDirty } from '../../hooks/useDiscardGuard'
import { requiredErrors } from '../../utils/required'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { InputField } from '../../components/forms'
import { cardShadow, radius } from '../../theme/layout'

/**
 * Crear un rol (Create.js de la web). Lo que se escribe pasa a como se escribe (sin pasar a mayúsculas).
 * Primero revisa los obligatorios (sin preguntar si faltan), luego pide confirmación y, si el backend responde 422, muestra
 * cada error debajo de su campo. Salir con datos escritos pide confirmación (FormScreen `dirty`).
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, gap: 12 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
})

// Límites del backend
const BASE_NAME_MAX = 80
const DESCRIPTION_MAX = 255
const TEXT_MAX = 255
const REQUIRED_KEYS = ['name', 'description', 'title']

const EMPTY_VALUES = { name: '', description: '', title: '' }

const RolesCreateContent = () => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const [values, setValues] = useState(EMPTY_VALUES)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const dirty = useDirty(values, true)
  const descriptionRef = useRef(null)

  usePageAction('Crear Rol')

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
      title: 'Crear Rol',
      message: 'Se guardará la información de rol en el sistema.',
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
      const response = await RolesService.store(payload)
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
            returnKeyType="next"
            // "Siguiente" pasa a Descripción SIN cerrar el teclado (blurOnSubmit por compatibilidad en Android)
            submitBehavior="submit"
            blurOnSubmit={false}
            onSubmitEditing={() => descriptionRef.current?.focus()}
          />
          <Text style={styles.hint}>Solo minúsculas y guion bajo, por ejemplo: jefe_planta</Text>
          <InputField
            ref={descriptionRef}
            icon="align-left"
            label="Descripción"
            required
            value={values.description}
            onChangeText={(text) => set('description', text)}
            errors={errors.description}
            placeholder="Descripción"
            maxLength={DESCRIPTION_MAX}
            multiline
          />
          <InputField
            icon="bookmark"
            label="Título"
            errors={errors['title']}
            required
            value={values.title}
            onChangeText={(text) => set('title', text)}
            maxLength={TEXT_MAX}
            placeholder="Título"
          />
        </View>
      </FormScroll>
      <FormFooter>
        <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
      </FormFooter>
    </FormScreen>
  )
}

const RolesCreate = (props) => (
  <FormGate>
    <RolesCreateContent {...props} />
  </FormGate>
)

export default RolesCreate
