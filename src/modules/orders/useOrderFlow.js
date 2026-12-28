import { useState } from 'react'
import { useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { open } from '../../navigation/params'
import OrdersService from '../../services/orders.service'
import { errorReason } from '../../utils/errorReason'
import OrderSheet from './OrderSheet'
import { canMove, canOrder, isApprovable, isAuthorizable, isCancelable, isDispatchable, isEditable, isManageable, isReturnable } from './order'

/** Lo que se le pide a una referencia: textos de la confirmación y del aviso. */
const MOVES = {
  approve: { icon: 'check', label: 'Aprobar referencia', verb: 'aprobada', success: true },
  suspend: { icon: 'pause-circle', label: 'Suspender referencia', verb: 'suspendida' },
  reject: { icon: 'x-circle', label: 'Rechazar referencia', verb: 'rechazada', danger: true },
  cancel: { icon: 'slash', label: 'Cancelar referencia', verb: 'cancelada', danger: true },
}

/**
 * Lo que se puede hacer con un pedido y con sus referencias, según su estado y los permisos.
 *
 * @param {Function} onChanged - (pedido) => void: el pedido actualizado, o nada si hay que volver a pedirlo
 * @returns {{ actionsOf: Function, movesOf: Function, sheet }} las acciones con `main` son las del botón grande de la ficha
 */
const useOrderFlow = (onChanged) => {
  const router = useRouter()
  const confirm = useConfirm()
  const toast = useToast()
  const session = useAuth()
  const [asked, setAsked] = useState(null)

  const run = async (question, request, done) => {
    if (!(await confirm({ icon: 'warning', question: '¿Deseas continuar?', cancelText: 'No, volver', ...question }))) return
    try {
      const response = await request()
      toast.success(done)
      onChanged(response.data?.order)
    } catch (error) {
      toast.error(errorReason(error))
      onChanged()
    }
  }

  const pending = (order) =>
    run(
      { title: 'Devolver a pendiente', message: 'Podrás completar el pedido y tendrás que aprobarlo otra vez. Las referencias agotadas y las que se cancelaron con él vuelven a pendientes en el pedido', emphasis: order.consecutive, confirmText: 'Sí, devolver' },
      () => OrdersService.sellerPending(order.id),
      'Pedido devuelto a pendiente',
    )

  const cancel = (order) =>
    run(
      { title: 'Cancelar Pedido', message: 'Se cancelarán todas las referencias del pedido', emphasis: order.consecutive, confirmText: 'Sí, cancelar', danger: true },
      () => OrdersService.sellerCancel(order.id),
      'Pedido cancelado',
    )

  const actionsOf = (order) => {
    const may = (action) => canOrder(session, action, order)
    const ask = (kind) => () => setAsked({ kind, order })
    return [
      isEditable(order) && may('seller_approve') && { icon: 'check', label: 'Aprobar pedido', main: true, success: true, onPress: ask('approve') },
      isApprovable(order) && may('managed_approve') && { icon: 'check', label: isManageable(order) ? 'Aprobar por cartera' : 'Aprobar las pendientes', main: true, success: true, onPress: ask('managedApprove') },
      isDispatchable(order) && may('dispatch') && { icon: 'truck', label: 'Despachar pedido', main: true, success: true, onPress: ask('dispatch') },
      isManageable(order) && isApprovable(order) && may('managed_approve') && { icon: 'check-square', label: 'Aprobar parcialmente', onPress: ask('managedPartial') },
      isAuthorizable(order) && may('managed_authorize') && { icon: 'check-circle', label: 'Autorizar despacho directo', onPress: ask('managedAuthorize') },
      isEditable(order) && may('update') && { icon: 'edit-3', label: 'Editar despacho y observación', onPress: () => open(router, '/orders/edit', { id: order.id }) },
      isReturnable(order) && may('seller_pending') && { icon: 'rotate-ccw', label: 'Devolver a pendiente', onPress: () => pending(order) },
      session.can('orders.audit') && { icon: 'clock', label: 'Ver historial de cambios', onPress: () => open(router, '/audit_timeline', { path: '/orders', permission: 'orders.audit', id: order.id, title: order.consecutive }) },
      isManageable(order) && may('managed_reject') && { icon: 'x-circle', label: 'Rechazar por cartera', danger: true, onPress: ask('managedReject') },
      isManageable(order) && may('managed_cancel') && { icon: 'x-circle', label: 'Cancelar por cartera', danger: true, onPress: ask('managedCancel') },
      isCancelable(order) && may('seller_cancel') && { icon: 'slash', label: 'Cancelar pedido', danger: true, onPress: () => cancel(order) },
    ].filter(Boolean)
  }

  const movesOf = (order, detail) =>
    Object.entries(MOVES)
      .filter(([move]) => canMove(order, detail, move) && canOrder(session, `details.${move}`, order))
      .map(([move, { verb, ...action }]) => ({
        ...action,
        onPress: () =>
          run(
            { title: action.label, message: `Quedará ${verb} la referencia`, emphasis: detail.product?.code, confirmText: 'Sí, continuar', danger: action.danger, success: action.success },
            () => OrdersService.moveDetail(detail.id, move),
            `Referencia ${verb}`,
          ),
      }))

  const sheet = asked ? (
    <OrderSheet
      key={`${asked.kind}-${asked.order.id}`}
      kind={asked.kind}
      order={asked.order}
      onClose={() => setAsked(null)}
      onRejected={() => onChanged()}
      onDone={(order) => {
        setAsked(null)
        onChanged(order)
      }}
    />
  ) : null

  return { actionsOf, movesOf, sheet }
}

export default useOrderFlow
