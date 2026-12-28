import { useRouter } from 'expo-router'
import ListRow from '../../components/ListRow'
import StatusPill from '../../components/StatusPill'
import { useAuth } from '../../context/AuthContext'
import { open } from '../../navigation/params'
import Sheet from '../dispatch/Sheet'
import { STATUS_TONES, branchName } from '../dispatch/dispatch'

/** Órdenes de despacho en las que quedó lo que se acaba de filtrar; al tocar una se abre su ficha. */
const ResultSheet = ({ orders, onClose }) => {
  const router = useRouter()
  const { can } = useAuth()
  const show = (order) => {
    onClose()
    open(router, '/dispatch_orders/show', { id: order.id })
  }
  return (
    <Sheet title="Filtro guardado" text={`${orders.length === 1 ? 'Quedó en esta orden' : 'Quedó en estas órdenes'} de despacho:`} onClose={onClose}>
      {orders.map((order, index) => (
        <ListRow
          key={order.id}
          card={false}
          first={index === 0}
          icon="truck"
          title={order.consecutive}
          subtitle={[order.branch?.company?.name, branchName(order.branch)].filter(Boolean).join(' · ')}
          right={<StatusPill label={order.status} tone={STATUS_TONES[order.status]} />}
          onPress={can('dispatch_orders.find') ? () => show(order) : undefined}
        />
      ))}
    </Sheet>
  )
}

export default ResultSheet
