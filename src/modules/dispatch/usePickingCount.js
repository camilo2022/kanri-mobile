import { useEffect, useRef, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import PickingOrdersService from '../../services/pickingOrders.service'
import { errorReason } from '../../utils/errorReason'

const WAIT = 900 // ms sin tocar nada antes de guardar

/**
 * Conteo del alistamiento que se guarda solo: cada cambio se ve al instante y se envía cuando se deja de tocar. Si no se
 * pudo guardar, lo contado sigue en pantalla con el aviso y se vuelve a intentar con el siguiente cambio o con `flush`.
 *
 * @param {Object|null} picking
 * @param {Function} onSaved - (alistamiento actualizado) => void
 * @returns {{ valueOf: Function, current: Function, change: Function, flush: Function, discard: Function, pending: boolean, error: string|null }}
 *   `current` es como `valueOf`, pero también con lo que aún no se ha dibujado; `flush()` guarda lo que falte y resuelve true si todo quedó guardado
 */
const usePickingCount = (picking, onSaved) => {
  const toast = useToast()
  const [edits, setEdits] = useState({}) // { idDeLaCantidad: { row, detail, quantity } } todavía sin confirmar
  const [error, setError] = useState(null)
  const latest = useRef({ picking, onSaved })
  const unsaved = useRef({})
  const running = useRef(null)
  const timer = useRef(null)
  const mounted = useRef(true)

  useEffect(() => {
    latest.current = { picking, onSaved }
  })

  const send = async (sent) => {
    const { picking: current } = latest.current
    const changes = Object.values(sent)
    if (current.status === 'Pendiente') {
      const details = [...new Set(changes.map((change) => change.detail.id))].map((id) => ({
        picking_order_detail_id: id,
        quantities: changes.filter((change) => change.detail.id === id).map((change) => ({ size_id: change.row.size_id, quantity: change.quantity })),
      }))
      return PickingOrdersService.update(current.id, details)
    }
    // En revisión el líder solo puede guardar talla por talla
    let response = null
    for (const { detail, row, quantity } of changes) {
      response = await PickingOrdersService.save({ picking_order_id: current.id, dispatch_order_detail_id: detail.dispatch_order_detail_id, size_id: row.size_id, quantity })
    }
    return response
  }

  const save = async (sent) => {
    try {
      const response = await send(sent)
      // Lo que se volvió a tocar mientras se guardaba sigue por enviar
      unsaved.current = Object.fromEntries(Object.entries(unsaved.current).filter(([key, change]) => sent[key]?.quantity !== change.quantity))
      latest.current.onSaved(response.data?.picking_order ?? latest.current.picking)
      setEdits(unsaved.current)
      setError(null)
      return true
    } catch (failure) {
      const reason = errorReason(failure, 'Revisa tu conexión.')
      setError(reason)
      if (!mounted.current) toast.error(`No se guardó el último conteo. ${reason}`)
      return false
    }
  }

  const flush = async () => {
    clearTimeout(timer.current)
    while (running.current) await running.current
    while (Object.keys(unsaved.current).length) {
      running.current = save(unsaved.current)
      const ok = await running.current
      running.current = null
      if (!ok) return false
    }
    return true
  }

  const change = (detail, row, quantity) => {
    unsaved.current = { ...unsaved.current, [row.id]: { detail, row, quantity } }
    setEdits(unsaved.current)
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, WAIT)
  }

  // Al cancelar el alistamiento lo que no se alcanzó a guardar ya no se envía
  const discard = () => {
    clearTimeout(timer.current)
    unsaved.current = {}
    setEdits({})
    setError(null)
  }

  // Al salir de la pantalla se envía lo último que se contó
  const leave = useRef(flush)
  useEffect(() => {
    leave.current = flush
  })
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      leave.current()
    }
  }, [])

  // Siempre con lo último, aunque la pantalla aún no se haya vuelto a dibujar (dos lecturas seguidas de la cámara)
  const current = (row) => unsaved.current[row.id]?.quantity ?? latest.current.picking?.details?.flatMap((detail) => detail.quantities).find((item) => item.id === row.id)?.quantity ?? row.quantity

  return { valueOf: (row) => edits[row.id]?.quantity ?? row.quantity, current, change, flush, discard, pending: Object.keys(edits).length > 0, error }
}

export default usePickingCount
