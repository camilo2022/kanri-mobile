import { useEffect, useState } from 'react'
import { useRouter } from 'expo-router'
import { useConfirm } from '../context/ConfirmContext'
import { useToast } from '../context/ToastContext'
import { usePageAction } from '../context/ChromeContext'
import { useGateTask } from '../components/FormGate'
import { useDirty } from './useDiscardGuard'
import { changedFields, isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../utils/changedFields'

const NONE = []

/**
 * Formulario de crear o editar un registro, con el mismo comportamiento de los formularios de la app: carga el registro,
 * al editar manda solo lo que cambió, pide confirmación, muestra cada error 422 bajo su campo y avisa al salir con datos
 * sin guardar. Va dentro de un `FormGate` y se dibuja con `components/crud/RecordForm.js`.
 *
 * @param {string} action - Título del encabezado y de la confirmación ('Editar Zona')
 * @param {string} message - Texto de la confirmación
 * @param {Object} initial - Valores con los que abre al crear
 * @param {Function} [find] - () => Promise con la respuesta de /find; si viene, es edición
 * @param {string} [itemKey] - Clave del registro en la respuesta
 * @param {Function} [toValues] - (registro) => valores del formulario
 * @param {Function} toBody - (valores, registro) => cuerpo completo que espera el backend
 * @param {Function} [diff] - (cuerpo, cuerpo guardado) => lo que cambió (por defecto, utils/changedFields)
 * @param {Function} [complete] - (cambios, cuerpo) => cambios con los datos que viajan en pareja
 * @param {Function} submit - (cuerpo) => Promise
 * @param {string[]} fields - Claves de error que tienen un campo en pantalla (las demás salen en el aviso)
 */
const useRecordForm = ({ action, message, initial, find, itemKey, toValues, toBody, diff = changedFields, complete = (payload) => payload, submit, fields }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const editing = !!find
  const [values, setValues] = useState(initial)
  const [saved, setSaved] = useState(null)
  const [record, setRecord] = useState(null)
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(editing)
  const [saving, setSaving] = useState(false)
  useGateTask(loading)
  const dirty = useDirty(values, !loading)

  usePageAction(action)

  useEffect(() => {
    if (!find) return
    let active = true
    find()
      .then((response) => {
        if (!active) return
        const found = response.data?.[itemKey] ?? {}
        const next = toValues(found)
        setRecord(found)
        setValues(next)
        setSaved(next)
        setLoading(false)
      })
      .catch((error) => {
        if (!active) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el registro')
        router.back()
      })
    return () => {
      active = false
    }
    // El registro se carga una vez, al abrir la pantalla
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Cambia uno o varios valores y quita los errores de esos campos (y los de `clear`)
  const patch = (next, clear = []) => {
    setValues((current) => ({ ...current, ...next }))
    setErrors((current) => ({ ...current, ...Object.fromEntries([...Object.keys(next), ...clear].map((key) => [key, undefined])) }))
  }
  const set = (key, value) => patch({ [key]: value })

  const save = async () => {
    if (saving) return
    const body = toBody(values, record)
    const payload = editing ? complete(diff(body, toBody(saved, record)), body) : body
    if (editing && isEmpty(payload)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: action,
      message,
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
      const response = await submit(payload)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      setSaving(false)
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        toast.info(noChangesMessage(error))
        return
      }
      if (error?.errors) {
        setErrors(error.errors)
        // Un error sin campo en pantalla (p. ej. `id`) se dice en el aviso
        const hidden = Object.entries(error.errors).find(([key]) => !fields.includes(key))
        toast.error([].concat(hidden?.[1] ?? [])[0] ?? error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo guardar')
      }
    }
  }

  // Errores de un campo; acepta varias claves del backend para el mismo campo. Devuelve siempre el mismo arreglo (no una
  // copia): los campos se desplazan a la vista cuando cambia, y una copia por render los movería en cada letra
  const errorsOf = (...keys) => keys.map((key) => errors[key]).find((list) => list?.length) ?? NONE

  return { values, record, loading, saving, dirty: dirty && !saving, set, patch, errorsOf, save }
}

export default useRecordForm
