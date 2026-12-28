import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import SearchSelectField from '../../components/SearchSelectField'
import FormGate, { useGateTask } from '../../components/FormGate'
import RecordForm, { FieldHint, FormSection } from '../../components/crud/RecordForm'
import { DateField, SelectField, normalizeSearch } from '../../components/forms'
import useRecordForm from '../../hooks/useRecordForm'
import VisitsService from '../../services/visits.service'
import { errorReason } from '../../utils/errorReason'
import { VISITED_LABELS, dayFrom, visitedName } from './visit'

/**
 * Programar una visita propia o cambiar su fecha (visits/Form.js de la web): lo demás no se puede cambiar. Lo que se
 * puede visitar lo dice el backend: los clientes de las zonas del vendedor o las sucursales de la mercaderista.
 *
 * @param {string|number} [id] - Visita a la que se le cambia la fecha; sin él, programa una nueva
 */
// Al enviar, lo visitado es la clase completa del modelo
const VISITED_CLASSES = {
  customer: 'App\\Models\\Customer',
  company: 'App\\Models\\Company',
  branch: 'App\\Models\\Branch',
}

const ScheduledDate = ({ form }) => {
  const [today] = useState(() => new Date())
  return <DateField label="Fecha programada" required value={form.values.scheduled_date} onChange={(next) => form.set('scheduled_date', next)} errors={form.errorsOf('scheduled_date')} minimumDate={today} />
}

const EditForm = ({ id }) => {
  const form = useRecordForm({
    action: 'Cambiar Fecha',
    message: 'Se cambiará la fecha programada de la visita.',
    initial: { scheduled_date: '' },
    find: () => VisitsService.find(id),
    itemKey: 'visit',
    toValues: (visit) => ({ scheduled_date: visit.scheduled_date ?? '' }),
    toBody: ({ scheduled_date }) => ({ scheduled_date }),
    submit: (body) => VisitsService.update(id, body),
    fields: ['scheduled_date'],
  })
  const { record } = form

  return (
    <RecordForm form={form} parentLabel={record ? `${VISITED_LABELS[record.visited_type]}: ${visitedName(record)}` : undefined}>
      <FormSection>
        <ScheduledDate form={form} />
        <FieldHint>Solo se puede cambiar la fecha. Para cambiar a quién se visita, cancela esta visita y programa otra.</FieldHint>
      </FormSection>
    </RecordForm>
  )
}

const toOption = ({ id, code, name, city }) => ({ value: id, label: [code, name, city].filter(Boolean).join(' - ') })

/** Cliente, razón social o sucursal, con buscador sobre lo que ya se cargó. */
const VisitedField = ({ items, value, ...props }) => {
  const options = items.map(toOption)
  const search = async (text) => options.filter(({ label }) => normalizeSearch(label).includes(normalizeSearch(text)))
  return <SearchSelectField required value={value} current={options.find((option) => option.value === value)} search={search} {...props} />
}

const byId = (items, id) => items.find((item) => item.id === id)

const CreateForm = ({ options }) => {
  const { visited_types: types, customers } = options
  const choosesType = types.length > 1
  const form = useRecordForm({
    action: 'Programar Visita',
    message: 'Se programará la visita a tu nombre.',
    initial: { visited_type: choosesType ? null : types[0], customer_id: null, company_id: null, branch_id: null, scheduled_date: dayFrom() },
    toBody: (values) => ({
      visited_type: VISITED_CLASSES[values.visited_type] ?? null,
      visited_id: values[`${values.visited_type}_id`] ?? null,
      scheduled_date: values.scheduled_date,
    }),
    submit: VisitsService.store,
    fields: ['visited_id', 'scheduled_date', ...(choosesType ? ['visited_type'] : [])],
  })
  const { visited_type: type, customer_id, company_id, branch_id } = form.values
  const companies = byId(customers, customer_id)?.companies ?? []
  const branches = byId(companies, company_id)?.branches ?? []
  // El error de lo visitado sale en el último selector, que es el que se envía
  const errorsOf = (level) => (type === level ? form.errorsOf('visited_id') : undefined)
  const pick = (next) => form.patch(next, ['visited_id'])

  return (
    <RecordForm form={form}>
      <FormSection>
        {choosesType ? (
          <SelectField
            icon="briefcase"
            label="¿A quién se visita?"
            required
            options={types.map((value) => ({ value, label: VISITED_LABELS[value] }))}
            value={type}
            onChange={(next) => pick({ visited_type: next, customer_id: null, company_id: null, branch_id: null })}
            errors={form.errorsOf('visited_type')}
            placeholder="Seleccione una opción"
          />
        ) : null}
        {type ? (
          <VisitedField
            icon="users"
            label={VISITED_LABELS.customer}
            items={customers}
            value={customer_id}
            onChange={(next) => pick({ customer_id: next, company_id: null, branch_id: null })}
            errors={errorsOf('customer')}
            placeholder="Seleccione un cliente"
          />
        ) : null}
        {['company', 'branch'].includes(type) ? (
          <VisitedField
            icon="briefcase"
            label={VISITED_LABELS.company}
            items={companies}
            value={company_id}
            onChange={(next) => pick({ company_id: next, branch_id: null })}
            errors={errorsOf('company')}
            placeholder={customer_id ? 'Seleccione una razón social' : 'Primero elige el cliente'}
            disabled={!customer_id}
          />
        ) : null}
        {type === 'branch' ? (
          <VisitedField
            icon="map-pin"
            label={VISITED_LABELS.branch}
            items={branches}
            value={branch_id}
            onChange={(next) => pick({ branch_id: next })}
            errors={errorsOf('branch')}
            placeholder={company_id ? 'Seleccione una sucursal' : 'Primero elige la razón social'}
            disabled={!company_id}
          />
        ) : null}
        <ScheduledDate form={form} />
      </FormSection>
    </RecordForm>
  )
}

/** Carga a quién puede visitar la persona antes de mostrar el formulario; si no hay a quién, dice por qué. */
const CreateLoader = () => {
  const router = useRouter()
  const { user } = useAuth()
  const [options, setOptions] = useState(null)
  const [error, setError] = useState(null)
  useGateTask(!options && !error)
  usePageAction('Programar Visita')

  const load = useCallback(
    () =>
      VisitsService.options()
        .then((response) => {
          setOptions(response.data)
          setError(null)
        })
        .catch((failure) => setError(errorReason(failure, 'No se pudo cargar a quién puedes visitar'))),
    [],
  )

  useEffect(() => {
    load()
  }, [load])

  if (error) return <ErrorState error={error} onRetry={load} />
  if (!options) return null
  if (options.customers.length && options.visited_types.length) return <CreateForm options={options} />

  return (
    <EmptyState
      icon="map-pin"
      tint="amber"
      title="No tienes a quién visitar"
      text={
        user?.employee_id
          ? 'No hay clientes en tus zonas ni sucursales asociadas a ti. Pide que te asignen tus zonas o tus sucursales.'
          : 'Tu usuario no está asociado a un empleado, por eso no puedes programar visitas.'
      }
      actionLabel="Volver"
      onAction={() => router.back()}
    />
  )
}

const VisitForm = ({ id }) => <FormGate>{id === undefined ? <CreateLoader /> : <EditForm id={id} />}</FormGate>

export default VisitForm
