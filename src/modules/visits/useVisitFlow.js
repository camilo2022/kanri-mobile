import { useState } from 'react'
import { useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { open } from '../../navigation/params'
import VisitsService from '../../services/visits.service'
import { errorReason } from '../../utils/errorReason'
import { formatDate } from '../people/List'
import VisitSheet from './VisitSheet'
import { canFinish, canObserve, canStart, canTakeOrder, canVisit, isProgrammed, visitedName } from './visit'

/**
 * Lo que se puede hacer con una visita, igual desde la lista y desde la ficha.
 *
 * @param {Function} onChanged - () => void: la visita cambió (o el backend dijo que ya no está como se veía)
 * @returns {{ actionsOf: Function, ask: Function, takeOrder: Function, sheet }} `actionsOf(visita)` son las acciones para un
 *   ActionSheet; `takeOrder(visita)` abre un pedido nuevo con el cliente puesto; `ask(tipo, visita)` abre la hoja de iniciar, finalizar u observar, que se dibuja con `sheet`
 */
const useVisitFlow = (onChanged) => {
  const router = useRouter()
  const confirm = useConfirm()
  const toast = useToast()
  const session = useAuth()
  const [asked, setAsked] = useState(null)

  const ask = (kind, visit) => setAsked({ kind, visit })

  const cancel = async (visit) => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Cancelar Visita',
      message: `La visita del ${formatDate(visit.scheduled_date)} quedará cancelada y no se podrá volver a activar:`,
      emphasis: visitedName(visit),
      question: '¿Deseas continuar?',
      confirmText: 'Sí, cancelar',
      cancelText: 'No, volver',
      danger: true,
    })
    if (!ok) return
    try {
      await VisitsService.remove(visit.id)
      toast.success('Visita cancelada con éxito')
    } catch (error) {
      toast.error(errorReason(error))
    }
    onChanged()
  }

  const takeOrder = (visit) => open(router, '/orders/create', { visitId: visit.id })

  const actionsOf = (visit) => [
    ...(canStart(session, visit) ? [{ icon: 'play', label: 'Iniciar visita', success: true, onPress: () => ask('start', visit) }] : []),
    ...(canTakeOrder(session, visit) ? [{ icon: 'shopping-bag', label: 'Crear pedido', success: true, onPress: () => takeOrder(visit) }] : []),
    ...(canFinish(session, visit) ? [{ icon: 'flag', label: 'Finalizar visita', success: true, onPress: () => ask('finish', visit) }] : []),
    ...(canObserve(session, visit) ? [{ icon: 'message-square', label: 'Agregar observación', onPress: () => ask('observation', visit) }] : []),
    {
      icon: 'clock',
      label: 'Ver historial de cambios',
      disabled: !visit.has_audits || !session.can('visits.audit'),
      onPress: () => open(router, '/audit_timeline', { path: '/visits', permission: 'visits.audit', id: visit.id, title: visitedName(visit) }),
    },
    ...(isProgrammed(visit)
      ? [
          {
            icon: 'calendar',
            label: 'Cambiar la fecha',
            disabled: !canVisit(session, 'find', visit) || !canVisit(session, 'update', visit),
            onPress: () => open(router, '/visits/edit', { id: visit.id }),
          },
          { icon: 'x-circle', label: 'Cancelar visita', danger: true, disabled: !canVisit(session, 'delete', visit), onPress: () => cancel(visit) },
        ]
      : []),
  ]

  const sheet = asked ? (
    <VisitSheet
      key={`${asked.kind}-${asked.visit.id}`}
      kind={asked.kind}
      visit={asked.visit}
      onClose={() => setAsked(null)}
      onRejected={onChanged}
      onDone={() => {
        setAsked(null)
        onChanged()
      }}
    />
  ) : null

  return { actionsOf, ask, takeOrder, cancel, sheet }
}

export default useVisitFlow
