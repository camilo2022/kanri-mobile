import FormGate from '../../components/FormGate'
import RecordForm, { FormSection } from '../../components/crud/RecordForm'
import useRecordForm from '../../hooks/useRecordForm'
import OrdersService from '../../services/orders.service'
import DispatchFields from './DispatchFields'
import { IMMEDIATE, branchName } from './order'

/** Cambia el despacho y la observación de un pedido pendiente; las referencias se cambian desde la ficha. */
const EditForm = ({ id }) => {
  const form = useRecordForm({
    action: 'Editar Pedido',
    message: 'Se actualizarán el despacho y la observación del pedido.',
    initial: { dispatch_type: IMMEDIATE, dispatch_date: '', observation_seller: '' },
    find: () => OrdersService.find(id),
    itemKey: 'order',
    toValues: (order) => ({ dispatch_type: order.dispatch_type, dispatch_date: order.dispatch_date ?? '', observation_seller: order.observation_seller ?? '' }),
    toBody: (values) => ({
      dispatch_type: values.dispatch_type,
      dispatch_date: values.dispatch_date || null,
      observation_seller: values.observation_seller.trim() || null,
    }),
    submit: (body) => OrdersService.update(id, body),
    fields: ['dispatch_type', 'dispatch_date', 'observation_seller'],
  })
  const { record } = form

  return (
    <RecordForm form={form} parentLabel={record ? `${record.consecutive} · ${branchName(record.branch)}` : undefined}>
      <FormSection>
        <DispatchFields values={form.values} onChange={form.patch} errorsOf={form.errorsOf} />
      </FormSection>
    </RecordForm>
  )
}

const OrderEdit = ({ id }) => (
  <FormGate>
    <EditForm id={id} />
  </FormGate>
)

export default OrderEdit
