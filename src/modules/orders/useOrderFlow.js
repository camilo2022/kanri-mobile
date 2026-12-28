import { useState } from 'react'
import { useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { open } from '../../navigation/params'
import OrdersService from '../../services/orders.service'
import { errorReason } from '../../utils/errorReason'
import OrderSheet from './OrderSheet'
import { canMove, canMoveMany, canOrder, isApprovable, isAuthorizable, isClosable, isDispatchable, isEditable, isInPortfolio, isReturnable, isSuspendable, plural } from './order'

/** Lo que se le pide a una referencia: textos de la confirmación y del aviso. */
const MOVES = {
  approve: { icon: 'check-circle', label: 'Aprobar', verb: 'aprobada', success: true },
  suspend: { icon: 'pause-circle', label: 'Suspender', verb: 'suspendida', tint: 'gray' },
  reject: { icon: 'x', label: 'Rechazar', verb: 'rechazada', danger: true, tint: 'orange' },
  cancel: { icon: 'slash', label: 'Cancelar', verb: 'cancelada', danger: true },
}

/**
 * Lo que se puede hacer con un pedido y con sus referencias, según su estado y los permisos.
 *
 * @param {Function} onChanged - (pedido) => void: el pedido actualizado, o nada si hay que volver a pedirlo
 * @returns {{ actionsOf: Function, movesOf: Function, bulkOf: Function, sheet }} las acciones con `main` son las del botón grande de la ficha
 */
const useOrderFlow = (onChanged) => {
  const router = useRouter()
  const confirm = useConfirm()
  const toast = useToast()
  const session = useAuth()
  const [asked, setAsked] = useState(null)
  const [moving, setMoving] = useState(false)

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
      isEditable(order) && may('seller_approve') && { icon: 'check-circle', label: 'Aprobar', main: true, success: true, onPress: ask('approve') },
      isApprovable(order) && may('managed_approve') && { icon: 'check-circle', label: 'Aprobar', main: true, success: true, onPress: ask('managedApprove') },
      isDispatchable(order) && may('dispatch') && { icon: 'truck', label: 'Despachar', main: true, success: true, onPress: ask('dispatch') },
      isAuthorizable(order) && may('managed_approve') && { icon: 'check', label: 'Aprobar parcial', tint: 'amber', onPress: ask('managedPartial') },
      isAuthorizable(order) && may('managed_authorize') && { icon: 'shield', label: 'Autorizar despacho', tint: 'blue', onPress: ask('managedAuthorize') },
      isInPortfolio(order) && (session.can('orders.update') || session.can('orders.update.managed')) && { icon: 'message-square', label: 'Cambiar observación de cartera', tint: 'navy', onPress: ask('managedObservation') },
      isEditable(order) && may('update') && { icon: 'edit-3', label: 'Editar despacho y observación', tint: 'navy', onPress: () => open(router, '/orders/edit', { id: order.id }) },
      isReturnable(order) && may('seller_pending') && { icon: 'rotate-ccw', label: 'Pendiente', tint: 'amber', onPress: () => pending(order) },
      session.can('orders.audit') && { icon: 'clock', label: 'Historial de cambios', tint: 'purple', onPress: () => open(router, '/audit_timeline', { path: '/orders', permission: 'orders.audit', id: order.id, title: order.consecutive }) },
      isSuspendable(order) && may('managed_suspend') && { icon: 'pause-circle', label: 'Suspender', tint: 'gray', onPress: ask('managedSuspend') },
      isClosable(order) && may('managed_reject') && { icon: 'x', label: 'Rechazar', danger: true, tint: 'orange', onPress: ask('managedReject') },
      isClosable(order) && may('managed_cancel') && { icon: 'slash', label: 'Cancelar', danger: true, onPress: ask('managedCancel') },
      isEditable(order) && may('seller_cancel') && { icon: 'slash', label: 'Cancelar', danger: true, onPress: () => cancel(order) },
    ].filter(Boolean)
  }

  const movesOf = (order, detail) =>
    Object.entries(MOVES)
      .filter(([move]) => canMove(order, detail, move) && canOrder(session, `details.${move}`, order))
      .map(([move, { verb, ...action }]) => ({
        ...action,
        onPress: () =>
          run(
            { title: `${action.label} referencia`, message: `Quedará ${verb} la referencia`, emphasis: detail.product?.code, confirmText: 'Sí, continuar', danger: action.danger, success: action.success },
            () => OrdersService.moveDetail(detail.id, move),
            `Referencia ${verb}`,
          ),
      }))

  /**
   * Lo que se le puede pedir a varias referencias marcadas a la vez.
   * @param {Function} onFailed - ([{ id, reason }]) => void: las que el servidor no aceptó
   */
  const bulkOf = (order, ids, onFailed) =>
    Object.entries(MOVES)
      .filter(([move]) => canMoveMany(order, move) && canOrder(session, `details.${move}`, order))
      .map(([move, { verb, ...action }]) => ({
        ...action,
        onPress: async () => {
          const count = plural(ids.length, 'referencia', 'referencias')
          const accepted = await confirm({ icon: 'warning', title: `${action.label} referencias`, message: 'Las que no se puedan cambiar quedan como están', emphasis: count, question: '¿Deseas continuar?', confirmText: 'Sí, continuar', cancelText: 'No, volver', danger: action.danger, success: action.success })
          if (!accepted) return
          setMoving(true)
          const failed = await OrdersService.moveDetails(ids, move)
          setMoving(false)
          const text = `${ids.length - failed.length} de ${count} ${verb}${ids.length === 1 ? '' : 's'}`
          if (failed.length) toast.error(text)
          else toast.success(text)
          onFailed(failed.map(({ id, error }) => ({ id, reason: errorReason(error) })))
          onChanged()
        },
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

  return { actionsOf, movesOf, bulkOf, moving, sheet }
}

export default useOrderFlow
