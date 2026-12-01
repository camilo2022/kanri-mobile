import { useRef, useState } from 'react'
import FormGate from '../../components/FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import CollectionsService from '../../services/collections.service'
import { useDirty } from '../../hooks/useDiscardGuard'
import { getPath, setPath } from '../../modules/catalogs'
import { requiredErrors } from '../../utils/required'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { DateField, InputField } from '../../components/forms'
import { cardShadow, radius } from '../../theme/layout'

/**
 * Crear un colección (Create.js de la web). Lo que se escribe pasa a MAYÚSCULAS, como en la web.
 * Primero revisa los obligatorios (sin preguntar si faltan), luego pide confirmación y, si el backend responde 422, muestra
 * cada error debajo de su campo. Salir con datos escritos pide confirmación (FormScreen `dirty`).
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, gap: 12 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
})

// Límites del backend
const BASE_NAME_MAX = 6
const DESCRIPTION_MAX = 255
const NUMBER_MAX = 5
const REQUIRED_KEYS = ['name', 'description', 'settings.code', 'settings.start_date', 'settings.end_date']

const EMPTY_VALUES = { name: '', description: '', settings: { code: '', start_date: '', end_date: '' } }

// La fecha va después de otra: el mínimo es el día siguiente
const minimumOf = (reference) => {
  const day = String(reference ?? '').slice(0, 10)
  if (!day) return undefined
  const minimumDate = new Date(`${day}T12:00:00`)
  minimumDate.setDate(minimumDate.getDate() + 1)
  return minimumDate
}

const CollectionsCreateContent = () => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const [values, setValues] = useState(EMPTY_VALUES)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const dirty = useDirty(values, true)
  const descriptionRef = useRef(null)

  usePageAction('Crear Colección')

  const set = (key, value) => {
    setValues((current) => setPath(structuredClone(current), key, value))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  const save = async () => {
    if (saving) return
    const missing = requiredErrors(values, REQUIRED_KEYS, getPath)
    if (Object.keys(missing).length) {
      setErrors((current) => ({ ...current, ...missing }))
      toast.error('Completa los campos obligatorios.')
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: 'Crear Colección',
      message: 'Se guardará la información de colección en el sistema.',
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
      const response = await CollectionsService.store(payload)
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
            upper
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
          <Text style={styles.hint}>Formato C12025 (C + número + año)</Text>
          <InputField
            ref={descriptionRef}
            icon="align-left"
            label="Descripción"
            required
            upper
            value={values.description}
            onChangeText={(text) => set('description', text)}
            errors={errors.description}
            placeholder="Descripción"
            maxLength={DESCRIPTION_MAX}
            multiline
          />
          <InputField
            icon="hash"
            label="Código"
            errors={errors['settings.code']}
            required
            value={getPath(values, 'settings.code')}
            onChangeText={(text) => set('settings.code', text.replace(/\D/g, ''))}
            keyboardType="number-pad"
            maxLength={NUMBER_MAX}
            placeholder="Código"
          />
          <DateField
            label="Fecha de inicio"
            errors={errors['settings.start_date']}
            required
            value={getPath(values, 'settings.start_date')}
            onChange={(next) => set('settings.start_date', next)}
          />
          <DateField
            label="Fecha de fin"
            errors={errors['settings.end_date']}
            required
            value={getPath(values, 'settings.end_date')}
            onChange={(next) => set('settings.end_date', next)}
            disabled={!String(getPath(values, 'settings.start_date') ?? '').slice(0, 10)}
            minimumDate={minimumOf(getPath(values, 'settings.start_date'))}
          />
        </View>
      </FormScroll>
      <FormFooter>
        <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
      </FormFooter>
    </FormScreen>
  )
}

const CollectionsCreate = (props) => (
  <FormGate>
    <CollectionsCreateContent {...props} />
  </FormGate>
)

export default CollectionsCreate
