import { useEffect, useState } from 'react'
import FormGate, { useGateTask } from '../../components/FormGate'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import UsersService from '../../services/users.service'
import Avatar from '../../components/Avatar'
import Button from '../../components/Button'
import { FieldLabel, InputField } from '../../components/forms'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import PasswordField from './PasswordField'
import Spinner from '../../components/Spinner'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'
import useChangedFields from '../../hooks/useChangedFields'
import { isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'

/**
 * Editar usuario (user/Edit.js de la web). El empleado solo se muestra. La contraseña es opcional; el backend valida
 * el formato (mínimo 8, mayúscula, minúscula, número y símbolo) y la confirmación.
 *
 * @param {string|number} id - Usuario a editar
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

const EMPTY = { employee_id: null, email: '', password: '', password_confirmation: '' }

const asList = (list) => (Array.isArray(list) ? list : [])

const UserEditContent = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [values, setValues] = useState(EMPTY)
  const [employee, setEmployee] = useState(null)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  useGateTask(loading)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)
  // Copia de lo cargado: al guardar solo se manda lo que cambió
  const changes = useChangedFields(values, !loading)

  usePageAction('Editar Usuario')

  useEffect(() => {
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

  // Solo lo que cambió: el empleado (nunca vacío, no se puede quitar) y el correo; la contraseña solo si se escribió
  const partialPayload = () => {
    const payload = changes({ employee_id: values.employee_id, email: values.email.trim() })
    if (payload.employee_id === null || payload.employee_id === '') delete payload.employee_id
    if (values.password || values.password_confirmation) {
      payload.password = values.password
      payload.password_confirmation = values.password_confirmation
    }
    return payload
  }

  const save = async () => {
    const payload = partialPayload()
    if (isEmpty(payload)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: 'Editar Usuario',
      message: 'Se guardará la nueva información del usuario en el sistema.',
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
      const response = await UsersService.update(id, payload)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        setSaving(false)
        toast.info(noChangesMessage(error))
        return
      }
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
              <View style={styles.note}>
                <Feather name="info" size={16} color={theme.warningDark} style={{ marginTop: 1 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.noteTitle}>Actualización de contraseña</Text>
                  <Text style={styles.noteText}>Si deseas actualizar la contraseña, escribe la contraseña y su confirmación. De lo contrario, deja los campos vacíos.</Text>
                </View>
              </View>
              <PasswordField
                label="Contraseña"
                value={values.password}
                onChangeText={(text) => set('password', text)}
                errors={passwordErrors}
                placeholder="Dejar en blanco para no cambiarla"
              />
              <PasswordField
                label="Confirmación Contraseña"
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

const UserEdit = (props) => (
  <FormGate>
    <UserEditContent {...props} />
  </FormGate>
)

export default UserEdit
