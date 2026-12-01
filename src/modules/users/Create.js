import { useState } from 'react'
import FormGate from '../../components/FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import useOptions from '../../hooks/useOptions'
import UsersService from '../../services/users.service'
import Button from '../../components/Button'
import { InputField, SelectField } from '../../components/forms'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import PasswordField from './PasswordField'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'

/**
 * Crear usuario (user/Create.js de la web). Se elige un empleado que aún no tenga usuario
 * (GET /employees/all?with_user=false). La contraseña es obligatoria; el backend valida el formato (mínimo 8,
 * mayúscula, minúscula, número y símbolo) y la confirmación.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 130 + NAV_SPACE, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  cardTitle: { fontFamily: font.poppinsSemi, fontSize: 13, letterSpacing: 0.5, color: t.textMuted, marginBottom: 12, textTransform: 'uppercase' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -8 },
})

// Empleados sin usuario, con la etiqueta de la web: "nombres apellidos | documento | cargo"
const EMPLOYEES = {
  url: '/employees/all',
  params: { with_user: false },
  listKey: 'employees',
  filter: (e) => !!e.position, // como la web: solo empleados con cargo
  label: (e) => `${e.person?.names ?? ''} ${e.person?.last_names ?? ''} | ${e.person?.document ?? ''} | ${e.position?.name ?? ''}`,
}

const EMPTY = { employee_id: null, email: '', password: '', password_confirmation: '' }

const asList = (list) => (Array.isArray(list) ? list : [])

const UserCreateContent = () => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { options: employees, loading: loadingEmployees } = useOptions(EMPLOYEES)
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, true)

  usePageAction('Crear Usuario')

  const set = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: 'Crear Usuario',
      message: 'Se guardará la información del usuario en el sistema.',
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
      const payload = { ...values, email: values.email.trim() }
      const response = await UsersService.store(payload)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar')
      }
      setSaving(false)
    }
  }

  // El backend responde "Las contraseñas no coinciden." sobre `password`; aquí va bajo la confirmación, como en la web
  const mismatch = (message) => message === 'Las contraseñas no coinciden.'
  const passwordErrors = asList(errors.password).filter((message) => !mismatch(message))
  const confirmationErrors = [...asList(errors.password_confirmation), ...asList(errors.password).filter(mismatch)]

  return (
    <FormScreen dirty={dirty && !saving}>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Empleado</Text>
            <SelectField
              icon="user"
              label="Empleado"
              required
              options={employees}
              value={values.employee_id}
              onChange={(next) => set('employee_id', next)}
              errors={errors.employee_id}
              placeholder={loadingEmployees ? 'Cargando empleados...' : 'Seleccione un empleado'}
            />
            <Text style={styles.hint}>Solo aparecen los empleados que aún no tienen usuario.</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Acceso</Text>
          <InputField
            icon="mail"
            label="Correo Electrónico"
            required
            value={values.email}
            onChangeText={(text) => set('email', text)}
            errors={errors.email}
            keyboardType="email-address"
            autoCorrect={false}
            maxLength={40}
            placeholder="correo@ejemplo.com"
          />
          <PasswordField
            label="Contraseña"
            required
            value={values.password}
            onChangeText={(text) => set('password', text)}
            errors={passwordErrors}
            placeholder="Contraseña"
          />
          <PasswordField
            label="Confirmación Contraseña"
            required
            value={values.password_confirmation}
            onChangeText={(text) => set('password_confirmation', text)}
            errors={confirmationErrors}
            placeholder="Confirmar contraseña"
          />
          <Text style={styles.hint}>Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo (@$!%*#?&._-).</Text>
        </View>
      </FormScroll>
      <FormFooter style={styles.footer}>
        <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
      </FormFooter>
    </FormScreen>
  )
}

const UserCreate = () => (
  <FormGate>
    <UserCreateContent />
  </FormGate>
)

export default UserCreate
