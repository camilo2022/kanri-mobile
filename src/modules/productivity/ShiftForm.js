import { useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import ProductivityService from '../../services/productivity.service'
import { processesService } from '../../services/processes.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import PageCard from '../../components/PageCard'
import { DateField, InputField } from '../../components/forms'
import { TimeField } from './TimeField'
import { IN_PROGRESS, shiftStatus } from './shiftModel'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'
import useChangedFields from '../../hooks/useChangedFields'
import { isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'

// Igual que el modelo de la web: el turno cuelga del proceso (App\Models\Process)
const MODEL_TYPE = 'App\\Models\\Process'

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  centerText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  processCard: { backgroundColor: t.infoSoft, borderRadius: radius.card, padding: 14, gap: 2, marginBottom: 12 },
  processLabel: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  processName: { fontFamily: font.montserratBold, fontSize: 16, color: t.navyText },
  alert: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: t.warningSoft, borderRadius: radius.input, padding: 12, marginBottom: 12 },
  alertText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.warningDark },
  locked: { opacity: 0.55 },
  clear: { alignSelf: 'flex-start', marginBottom: 4 },
  clearText: { fontFamily: font.inter, fontSize: 13, color: t.danger },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -6, marginBottom: 4 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
})

// Bloquea un grupo de campos (solo se puede cambiar la hora de fin de un turno en curso, como en la web)
const Locked = ({ locked, style, children }) => {
  const styles = useStyles(makeStyles)
  return (
    <View pointerEvents={locked ? 'none' : 'auto'} style={[locked && styles.locked, style]}>
      {children}
    </View>
  )
}

/**
 * Programar o editar un turno del proceso (el modal "Programar turno" de la web). Al crear llega `processId`; al
 * editar se toma el proceso del turno. Un turno en curso solo deja cambiar la hora de fin; uno terminado o
 * desactivado no se edita (el backend lo rechaza). Solo se piden fecha, horario y, si el proceso se mide por lotes,
 * la meta por hora: es lo que valida ProductivityStoreRequest / UpdateRequest (settings.goal_hour). Las paradas ya no
 * son del turno: se registran en cada trabajo desde el puesto.
 *
 * @param {string} [id] - Si viene, es edición
 * @param {string} [processId] - Proceso al que se programa (solo al crear)
 */
const ShiftForm = ({ id, processId }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const editing = id !== undefined && id !== null

  const [form, setForm] = useState({ date: '', goal_hour: '', start_time: '', end_time: '', break_start: '', break_end: '' })
  const [shift, setShift] = useState(null) // turno guardado, al editar
  const [process, setProcess] = useState(null)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(form, !loading)
  // Copia de lo cargado: al editar solo se manda lo que cambió (un turno en curso solo acepta la hora de fin)
  const changes = useChangedFields(form, !loading)

  usePageAction(editing ? 'Editar Turno' : 'Programar Turno')

  // Turno (si se edita) y proceso al que pertenece
  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        let target = processId
        if (editing) {
          const response = await ProductivityService.find(id)
          const record = response.data?.productivity ?? {}
          if (!active) return
          target = record.model_id
          setShift(record)
          setForm({
            date: record.date ?? '',
            goal_hour: record.settings?.goal_hour ?? '',
            start_time: String(record.start_time ?? '').slice(0, 5),
            end_time: String(record.end_time ?? '').slice(0, 5),
            break_start: String(record.settings?.break?.start ?? '').slice(0, 5),
            break_end: String(record.settings?.break?.end ?? '').slice(0, 5),
          })
        }
        const response = await processesService.find(target)
        if (active) setProcess(response.data?.process ?? null)
      } catch (error) {
        if (!active) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el turno')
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
  }, [id, processId])

  // El backend ya no manda el estado del turno: se calcula con la fecha y el horario (como utils/shiftStatus.js)
  const onlyEndTime = shiftStatus(shift) === IN_PROGRESS
  // Medido por lotes: el proceso pide la meta por hora
  const isLots = process?.settings?.productivity_measurement === 'lots'
  const modelId = editing ? shift?.model_id : processId

  const setField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }))
    const errorKey = key === 'break_start' ? 'settings.break.start' : key === 'break_end' ? 'settings.break.end' : key
    setErrors((current) => ({ ...current, [errorKey]: undefined }))
  }

  // Igual que la web: no se guarda con algún campo vacío (la meta por hora solo si el proceso es por lotes)
  // El descanso es opcional (settings.break), pero si hay uno debe haber el otro
  const optional = ['break_start', 'break_end']
  const incomplete = Object.entries(form).some(([key, value]) => !value && !optional.includes(key) && (key !== 'goal_hour' || isLots))
  const hasBreak = !!(form.break_start || form.break_end)

  // settings va como bloque completo: se compara entero (texto) para notar también que se quitó el descanso
  const shiftSettings = (values) => ({
    goal_hour: values.goal_hour ? Number(values.goal_hour) : null,
    ...(values.break_start || values.break_end ? { break: { start: values.break_start, end: values.break_end } } : {}),
  })
  const editChanges = () => {
    const result = changes(form, (values) => ({
      date: values.date,
      start_time: values.start_time,
      end_time: values.end_time,
      settings: JSON.stringify(shiftSettings(values)),
    }))
    if (result.settings !== undefined) result.settings = shiftSettings(form)
    return result
  }

  const save = async () => {
    const partial = editing ? editChanges() : null
    if (editing && isEmpty(partial)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: editing ? 'Actualizar Turno' : 'Guardar Turno',
      message: 'Se guardará la información del turno en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, guardar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    // Mismas reglas que ProductivityStoreRequest / UpdateRequest para settings.break
    if (hasBreak) {
      const breakErrors = {}
      if (!form.break_start) breakErrors['settings.break.start'] = ['El campo inicio del descanso es obligatorio cuando fin del descanso está presente.']
      else if (!form.break_end) breakErrors['settings.break.end'] = ['El campo fin del descanso es obligatorio cuando inicio del descanso está presente.']
      else if (form.break_end <= form.break_start) breakErrors['settings.break.end'] = ['El fin del descanso debe ser posterior al inicio del descanso.']
      else if (form.break_start < form.start_time || form.break_end > form.end_time) breakErrors['settings.break.start'] = ['El descanso debe estar dentro del horario del turno.']
      if (Object.keys(breakErrors).length) {
        setErrors((current) => ({ ...current, ...breakErrors }))
        toast.error('Revisa el descanso del turno.')
        return
      }
    }
    setSaving(true)
    const payload = editing
      ? partial
      : {
          date: form.date,
          start_time: form.start_time,
          end_time: form.end_time,
          settings: shiftSettings(form),
          model_type: MODEL_TYPE,
          model_id: Number(modelId),
        }
    try {
      const response = editing ? await ProductivityService.update(id, payload) : await ProductivityService.store(payload)
      toast.success(response.message ?? 'Turno guardado')
      router.back()
    } catch (error) {
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        setSaving(false)
        toast.info(noChangesMessage(error))
        return
      }
      setErrors(error?.errors ?? {})
      toast.error(error?.errors ? (error.message ?? 'Error de validación.') : (error?.error?.message ?? 'No se pudo guardar el turno'))
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  // Errores que no son de un campo concreto (turno inexistente, ya terminado, etc.)
  const general = [errors.id, errors.model_id].flat().filter(Boolean)

  return (
    <FormScreen dirty={dirty && !saving}>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.processCard}>
          <Text style={styles.processLabel}>{editing ? 'Turno de' : 'Se creará en'}</Text>
          <Text style={styles.processName}>{process?.name ?? '—'}</Text>
        </View>

        {onlyEndTime ? (
          <View style={styles.alert}>
            <Feather name="info" size={16} color={theme.warningDark} />
            <Text style={styles.alertText}>El turno ya está en curso: solo puedes cambiar la hora de fin.</Text>
          </View>
        ) : null}

        {general.map((message) => (
          <View key={message} style={styles.alert}>
            <Feather name="alert-circle" size={16} color={theme.danger} />
            <Text style={styles.alertText}>{message}</Text>
          </View>
        ))}

        <PageCard title="Horario">
          <Locked locked={onlyEndTime}>
            <DateField label="Fecha" required errors={errors.date} value={form.date} onChange={(value) => setField('date', value)} />
            {isLots ? (
              <InputField
                icon="target"
                label="Meta por hora"
                required
                errors={errors['settings.goal_hour']}
                value={String(form.goal_hour ?? '')}
                onChangeText={(text) => setField('goal_hour', text.replace(/[^0-9.]/g, ''))}
                placeholder="Unidades"
                keyboardType="decimal-pad"
              />
            ) : null}
          </Locked>
          <Locked locked={onlyEndTime}>
            <TimeField label="Hora de inicio" required errors={errors.start_time} value={form.start_time} onChange={(value) => setField('start_time', value)} />
          </Locked>
          <TimeField label="Hora de fin" required errors={errors.end_time} value={form.end_time} onChange={(value) => setField('end_time', value)} />
        </PageCard>

        <PageCard title="Descanso (opcional)">
          <Locked locked={onlyEndTime}>
            <TimeField label="Inicio del descanso" errors={errors['settings.break.start']} value={form.break_start} onChange={(value) => setField('break_start', value)} />
            <TimeField label="Fin del descanso" errors={errors['settings.break.end']} value={form.break_end} onChange={(value) => setField('break_end', value)} />
            {hasBreak ? (
              <Pressable style={styles.clear} onPress={() => setForm((current) => ({ ...current, break_start: '', break_end: '' }))}>
                <Text style={styles.clearText}>Quitar descanso</Text>
              </Pressable>
            ) : null}
          </Locked>
        </PageCard>
      </FormScroll>

      <FormFooter style={styles.footer}>
        <Button variant="save" icon="save" title="Guardar" loading={saving} disabled={incomplete} onPress={save} />
      </FormFooter>
    </FormScreen>
  )
}

export default ShiftForm
