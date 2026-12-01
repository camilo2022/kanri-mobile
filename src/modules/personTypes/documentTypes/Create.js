import { useRef, useState } from 'react'
import FormGate from '../../../components/FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../../context/ConfirmContext'
import { useToast } from '../../../context/ToastContext'
import { usePageAction } from '../../../context/ChromeContext'
import DocumentTypesService from '../../../services/document_types.service'
import { useDirty } from '../../../hooks/useDiscardGuard'
import { requiredErrors } from '../../../utils/required'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import Button from '../../../components/Button'
import FormScreen, { FormFooter, FormScroll } from '../../../components/FormScreen'
import { InputField } from '../../../components/forms'
import { cardShadow, radius } from '../../../theme/layout'

/**
 * Crear un tipo de documento de tipo de persona (Create.js de la web). Lo que se escribe pasa a MAYÚSCULAS, como en la web.
 * Primero revisa los obligatorios (sin preguntar si faltan), luego pide confirmación y, si el backend responde 422, muestra
 * cada error debajo de su campo. Salir con datos escritos pide confirmación (FormScreen `dirty`).
 *
 * @param {string|number} props.parentId - Id del padre (se envía como person_type_id)
 * @param {string} [props.parentLabel] - "Tipo de Persona: NOMBRE" (se muestra arriba del formulario)
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, gap: 12 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.tints.blue.bg, borderRadius: radius.input, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.tints.blue.fg },
})

// Límites del backend
const BASE_NAME_MAX = 50
const DESCRIPTION_MAX = 255
const REQUIRED_KEYS = ['name', 'description']

const EMPTY_VALUES = { name: '', description: '' }

const DocumentTypesCreateContent = ({ parentId, parentLabel }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [values, setValues] = useState(EMPTY_VALUES)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const dirty = useDirty(values, true)
  const descriptionRef = useRef(null)

  usePageAction('Crear Tipo de Documento')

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
      title: 'Crear Tipo de Documento',
      message: 'Se guardará la información de tipo de documento en el sistema.',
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
      payload.person_type_id = Number(parentId)
      const response = await DocumentTypesService.store(payload)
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
        </View>
      </FormScroll>
      <FormFooter>
        <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
      </FormFooter>
    </FormScreen>
  )
}

const DocumentTypesCreate = (props) => (
  <FormGate>
    <DocumentTypesCreateContent {...props} />
  </FormGate>
)

export default DocumentTypesCreate
