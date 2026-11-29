import { useEffect, useState } from 'react'
import FormGate, { useGateTask } from '../../components/FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import useOptions from '../../hooks/useOptions'
import UsersService from '../../services/users.service'
import Avatar from '../../components/Avatar'
import Button from '../../components/Button'
import { FieldLabel, InputField, SelectField } from '../../components/forms'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import PasswordField from './PasswordField'
import Spinner from '../../components/Spinner'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'

/**
 * Crear y editar usuario (user/Create.js y user/Edit.js de la web). Al crear se elige un empleado que aún no tenga
 * usuario (GET /employees/all?with_user=false); al editar el empleado solo se muestra. La contraseña es
 * obligatoria al crear y opcional al editar; el backend valida el formato (mínimo 8, mayúscula, minúscula, número
 * y símbolo) y la confirmación.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 130 + NAV_SPACE, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  cardTitle: { fontFamily: font.poppinsSemi, fontSize: 13, letterSpacing: 0.5, color: t.textMuted, marginBottom: 12, textTransform: 'uppercase' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  employee: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.tertiaryBg, borderRadius: 12, padding: 12 },
  employeeName: { fontFamily: font.montserratSemi, fontSize: 14, color: t.textEmphasis },
  employeeDetail: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -8 },
  note: { flexDirection: 'row', gap: 10, backgroundColor: t.warningSoft, borderRadius: 12, padding: 12, marginBottom: 16 },
  noteTitle: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.warningDark },
  noteText: { fontFamily: font.inter, fontSize: 12, color: t.warningDark, marginTop: 2, lineHeight: 17 },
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

const UserFormContent = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const editing = id !== undefined && id !== null
  const { options: employees, loading: loadingEmployees } = useOptions(editing ? null : EMPLOYEES)
  const [values, setValues] = useState(EMPTY)
  const [employee, setEmployee] = useState(null)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(editing)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)

  usePageAction(editing ? 'Editar Usuario' : 'Crear Usuario')

  useEffect(() => {
    if (!editing) return
    let active = true
    UsersService.find(id)
      .then((response) => {
        if (!active) return
        const user = response.data?.user ?? {}
        setEmployee(user.employee ?? null)
        setValues({ employee_id: user.employee?.id ?? user.employee_id ?? null, email: user.email ?? '', password: '', password_confirmation: '' })
      })
      .catch((error) => {
        toast.error(error?.error?.message ?? 'No se pudo cargar el usuario')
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
    const ok = await confirm({
      icon: 'question',
      title: `${editing ? 'Editar' : 'Crear'} Usuario`,
      message: `Se guardará ${editing ? 'la nueva información' : 'la información'} del usuario en el sistema.`,
      question: '¿Deseas continuar?',
      confirmText: editing ? 'Sí, actualizar' : 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      // Igual que la web: al editar, las contraseñas viajan vacías si no se quieren cambiar
      const payload = { ...values, email: values.email.trim() }
      const response = await (editing ? UsersService.update(id, payload) : UsersService.store(payload))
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

  const person = employee?.person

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
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Empleado</Text>
              {editing ? (
                <View>
                  <FieldLabel icon="user" label="Empleado" />
                  <View style={styles.employee}>
                    <Avatar name={person?.names} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.employeeName}>{`${person?.names ?? ''} ${person?.last_names ?? ''}`.trim() || '—'}</Text>
                      <Text style={styles.employeeDetail}>
                        {person?.document ?? 'N/A'} · {employee?.position?.name ?? 'N/A'}
                      </Text>
                    </View>
                    <Feather name="lock" size={16} color={theme.gray400} />
                  </View>
                  {asList(errors.employee_id).length ? <Text style={[styles.hint, { color: theme.danger, marginTop: 6 }]}>{asList(errors.employee_id).join('\n')}</Text> : null}
                </View>
              ) : (
                <>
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
                </>
              )}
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
              {editing ? (
                <View style={styles.note}>
                  <Feather name="info" size={16} color={theme.warningDark} style={{ marginTop: 1 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.noteTitle}>Actualización de contraseña</Text>
                    <Text style={styles.noteText}>Si deseas actualizar la contraseña, escribe la contraseña y su confirmación. De lo contrario, deja los campos vacíos.</Text>
                  </View>
                </View>
              ) : null}
              <PasswordField
                label="Contraseña"
                required={!editing}
                value={values.password}
                onChangeText={(text) => set('password', text)}
                errors={passwordErrors}
                placeholder={editing ? 'Dejar en blanco para no cambiarla' : 'Contraseña'}
              />
              <PasswordField
                label="Confirmación Contraseña"
                required={!editing}
                value={values.password_confirmation}
                onChangeText={(text) => set('password_confirmation', text)}
                errors={confirmationErrors}
                placeholder="Confirmar contraseña"
              />
              <Text style={styles.hint}>Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo (@$!%*#?&._-).</Text>
            </View>
          </>
        )}
      </FormScroll>
      {loading ? null : (
        <FormFooter style={styles.footer}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </FormFooter>
      )}
    </FormScreen>
  )
}

const UserForm = (props) => (
  <FormGate>
    <UserFormContent {...props} />
  </FormGate>
)

export default UserForm
