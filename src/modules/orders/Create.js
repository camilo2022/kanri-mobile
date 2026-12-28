import { useCallback, useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import ErrorState from '../../components/ErrorState'
import FormGate, { useGateTask } from '../../components/FormGate'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import InfoLine from '../../components/InfoLine'
import PageCard from '../../components/PageCard'
import ParentLabel from '../../components/ParentLabel'
import SearchSelectField from '../../components/SearchSelectField'
import SizeTable from '../../components/SizeTable'
import { FormSection } from '../../components/crud/RecordForm'
import { normalizeSearch } from '../../components/forms'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import useHeadquarter from '../../hooks/useHeadquarter'
import { open } from '../../navigation/params'
import OrdersService from '../../services/orders.service'
import VisitsService from '../../services/visits.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { errorReason } from '../../utils/errorReason'
import useReferences from '../inventories/useReferences'
import useWarehouses from '../inventories/useWarehouses'
import AlertBox from './AlertBox'
import DetailCard from './DetailCard'
import DetailSheet from './DetailSheet'
import DispatchFields from './DispatchFields'
import StepBar from './StepBar'
import { IMMEDIATE, branchName, dispatchText, isSeller, plural, sum, toQuantities, totalsOf, usedSizes } from './order'

/**
 * Crear un pedido por pasos: cliente, despacho, referencias y resumen. Los clientes son los de las zonas del vendedor
 * (/visits/options). Desde una visita llega con el cliente puesto y el pedido queda asociado a ella.
 *
 * @param {string|number} [visitId]
 */
const STEPS = ['Cliente', 'Despacho', 'Referencias', 'Resumen']
const NONE = []

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, gap: 14 },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted },
  count: { fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  buttons: { flexDirection: 'row', gap: 12 },
})

const byId = (items, id) => items.find((item) => item.id === id)
const only = (items) => (items.length === 1 ? items[0].id : null)

/** Cliente, razón social y sucursal de la visita. Solo el cliente queda fijo: el pedido puede ser para otra de sus sucursales. */
const visitTarget = (visit) => {
  if (!visit) return null
  const { visited_type: type, visited, visited_id: id } = visit
  if (type === 'customer') return { customer_id: id, company_id: visit.branch?.company_id ?? null, branch_id: visit.branch?.id ?? null }
  if (type === 'company') return { customer_id: visited?.customer_id, company_id: id, branch_id: visit.branch?.id ?? null }
  return { customer_id: visited?.company?.customer_id, company_id: visited?.company_id, branch_id: id }
}

/** Selector con buscador sobre lo que ya se cargó. */
const PickField = ({ items, value, ...props }) => {
  const options = items.map((item) => ({ value: item.id, label: [item.code, item.name, item.city].filter(Boolean).join(' - ') }))
  const search = async (text) => options.filter(({ label }) => normalizeSearch(label).includes(normalizeSearch(text)))
  return <SearchSelectField required value={value} current={options.find((option) => option.value === value)} search={search} {...props} />
}

const CreateForm = ({ customers, visit, headquarter }) => {
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const toast = useToast()
  const confirm = useConfirm()
  const warehouses = useWarehouses(headquarter.id)
  const references = useReferences()
  const [client, setClient] = useState(() => {
    const target = visitTarget(visit) ?? { customer_id: only(customers), company_id: null, branch_id: null }
    const companies = byId(customers, target.customer_id)?.companies ?? NONE
    const company = byId(companies, target.company_id) ?? byId(companies, only(companies))
    const branches = company?.branches ?? NONE
    return { customer_id: target.customer_id, company_id: company?.id ?? null, branch_id: byId(branches, target.branch_id)?.id ?? only(branches) }
  })
  const [dispatch, setDispatch] = useState({ dispatch_type: IMMEDIATE, dispatch_date: '', observation_seller: '' })
  const [details, setDetails] = useState([])
  const [step, setStep] = useState(0)
  const [asked, setAsked] = useState(null) // { detail } abre la hoja: con la referencia que se cambia o vacía para agregar
  const [warehouseId, setWarehouseId] = useState(null)
  const [errors, setErrors] = useState({})
  const [detailErrors, setDetailErrors] = useState({}) // por referencia (product_id)
  const [alert, setAlert] = useState(null)
  const [saving, setSaving] = useState(false)
  const scroll = useRef(null)

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false })
  }, [step])

  const companies = byId(customers, client.customer_id)?.companies ?? NONE
  const company = byId(companies, client.company_id)
  const branches = company?.branches ?? NONE
  const branch = byId(branches, client.branch_id)
  const units = details.reduce((total, detail) => total + sum(detail.quantities), 0)
  const summary = `${plural(details.length, 'referencia', 'referencias')} · ${plural(units, 'unidad', 'unidades')}`

  const missing = [!branch, dispatch.dispatch_type !== IMMEDIATE && !dispatch.dispatch_date, !details.length]
  const firstMissing = missing.indexOf(true)
  const reach = firstMissing === -1 ? STEPS.length - 1 : firstMissing
  const dirty = !saving && (details.length > 0 || !!dispatch.observation_seller.trim())

  const errorsOf = (key) => errors[key] ?? NONE
  const clear = (...keys) => setErrors((current) => ({ ...current, ...Object.fromEntries(keys.map((key) => [key, undefined])) }))

  const pickCustomer = (id) => {
    const nextCompanies = byId(customers, id)?.companies ?? NONE
    const company_id = only(nextCompanies)
    setClient({ customer_id: id, company_id, branch_id: only(byId(nextCompanies, company_id)?.branches ?? NONE) })
    clear('branch_id')
  }
  const pickCompany = (id) => {
    setClient((current) => ({ ...current, company_id: id, branch_id: only(byId(companies, id)?.branches ?? NONE) }))
    clear('branch_id')
  }
  const pickBranch = (id) => {
    setClient((current) => ({ ...current, branch_id: id }))
    clear('branch_id')
  }

  const saveDetail = async (next) => {
    const editing = !!asked.detail
    setDetails((current) => (editing ? current.map((detail) => (detail.product_id === next.product_id ? next : detail)) : [...current, next]))
    setDetailErrors((current) => ({ ...current, [next.product_id]: undefined }))
    setWarehouseId(next.warehouse_id)
    if (editing) setAsked(null)
  }

  const removeDetail = async (detail) => {
    const ok = await confirm({ icon: 'warning', title: 'Quitar referencia', message: 'Se quitará del pedido la referencia', emphasis: detail.code, confirmText: 'Sí, quitar', cancelText: 'No, volver', danger: true })
    if (ok) setDetails((current) => current.filter((item) => item.product_id !== detail.product_id))
  }

  const go = (next) => {
    setAlert(null)
    setStep(next)
  }

  // Lleva al primer paso con errores; los de una referencia quedan en su tarjeta
  const showErrors = (found) => {
    const byProduct = {}
    Object.entries(found).forEach(([key, messages]) => {
      const index = /^details\.(\d+)/.exec(key)?.[1]
      const product = index === undefined ? null : details[index]?.product_id
      if (product) byProduct[product] = [...(byProduct[product] ?? []), ...messages]
    })
    const keys = Object.keys(found)
    setErrors(found)
    setDetailErrors(byProduct)
    if (found.branch_id) setStep(0)
    else if (['dispatch_type', 'dispatch_date', 'observation_seller'].some((key) => found[key])) setStep(1)
    else if (Object.keys(byProduct).length) setStep(2)
    const general = keys.find((key) => !['branch_id', 'dispatch_type', 'dispatch_date', 'observation_seller'].includes(key) && !/^details\.\d+/.test(key))
    const failed = Object.keys(byProduct).length
    setAlert(general ? found[general][0] : failed ? `Revisa ${plural(failed, 'referencia', 'referencias')}: el pedido no se ha guardado.` : null)
  }

  const save = async () => {
    if (saving) return
    setSaving(true)
    setAlert(null)
    try {
      const response = await OrdersService.store({
        headquarter_id: headquarter.id,
        branch_id: branch.id,
        ...(visit && { visit_id: visit.id }),
        dispatch_type: dispatch.dispatch_type,
        ...(dispatch.dispatch_type !== IMMEDIATE && { dispatch_date: dispatch.dispatch_date }),
        ...(dispatch.observation_seller.trim() && { observation_seller: dispatch.observation_seller.trim() }),
        details: details.map((detail) => ({ product_id: detail.product_id, warehouse_id: detail.warehouse_id, quantities: toQuantities(detail) })),
      })
      const { order } = response.data
      toast.success(`Pedido ${order.consecutive} creado`)
      open(router, '/orders/show', { id: order.id }, 'replace')
    } catch (error) {
      setSaving(false)
      if (error?.errors) showErrors(error.errors)
      // Si el servidor tardó, el pedido pudo quedar creado: guardarlo otra vez lo duplicaría
      else setAlert(error?.error?.timeout ? 'El servidor tardó en responder y el pedido pudo quedar guardado. Revísalo en la lista de pedidos antes de guardarlo otra vez.' : errorReason(error, 'No se pudo guardar el pedido'))
    }
  }

  return (
    <FormScreen dirty={dirty}>
      <FormScroll ref={scroll} contentContainerStyle={styles.scroll}>
        <StepBar steps={STEPS} current={step} reach={reach} onPick={go} />
        <AlertBox message={alert} />
        {step > 0 && branch ? <ParentLabel label={`${company.name} · ${branchName(branch)}`} /> : null}

        {step === 0 ? (
          <FormSection>
            <PickField icon="users" label="Cliente" items={customers} value={client.customer_id} onChange={pickCustomer} placeholder="Seleccione un cliente" disabled={!!visit} />
            <PickField icon="briefcase" label="Razón social" items={companies} value={client.company_id} onChange={pickCompany} placeholder={client.customer_id ? 'Seleccione una razón social' : 'Primero elige el cliente'} disabled={!client.customer_id} />
            <PickField icon="map-pin" label="Sucursal" items={branches} value={client.branch_id} onChange={pickBranch} errors={errorsOf('branch_id')} placeholder={company ? 'Seleccione una sucursal' : 'Primero elige la razón social'} disabled={!company} />
            <Text style={styles.text}>{`Sede: ${headquarter.name}.${visit ? ' El pedido queda en la visita en curso.' : ''}`}</Text>
          </FormSection>
        ) : null}

        {step === 1 ? (
          <FormSection>
            <DispatchFields
              values={dispatch}
              onChange={(next) => {
                setDispatch((current) => ({ ...current, ...next }))
                clear(...Object.keys(next))
              }}
              errorsOf={errorsOf}
            />
          </FormSection>
        ) : null}

        {step === 2 ? (
          <>
            <Button variant="add" icon="plus" title="Agregar referencia" onPress={() => setAsked({})} disabled={warehouses.loading || !warehouses.options.length} />
            {!warehouses.loading && !warehouses.options.length ? <AlertBox message="No tienes bodegas asignadas en esta sede: pide que te las asignen para tomar pedidos." /> : null}
            {details.length ? <Text style={styles.count}>{summary}</Text> : <EmptyState compact icon="tag" title="Sin referencias" text="Agrega las referencias que pide el cliente." />}
            {details.map((detail) => (
              <DetailCard key={detail.product_id} code={detail.code} warehouse={detail.warehouse} item={detail} errors={detailErrors[detail.product_id]} onPress={() => setAsked({ detail })} onRemove={() => removeDetail(detail)} />
            ))}
          </>
        ) : null}

        {step === 3 ? (
          <>
            <PageCard title="Pedido" style={{ marginBottom: 0 }}>
              <InfoLine first icon="users" label="Cliente" value={byId(customers, client.customer_id)?.name} />
              <InfoLine icon="briefcase" label="Razón social" value={company?.name} />
              <InfoLine icon="map-pin" label="Sucursal" value={[branchName(branch), branch?.city].filter(Boolean).join(' - ')} />
              <InfoLine icon="home" label="Sede" value={headquarter.name} />
              <InfoLine icon="truck" label="Despacho" value={dispatchText(dispatch)} />
              {dispatch.observation_seller.trim() ? <InfoLine icon="message-square" label="Observación" value={dispatch.observation_seller.trim()} /> : null}
            </PageCard>
            <PageCard title={summary}>
              <SizeTable
                sizes={usedSizes(details)}
                labelWidth={104}
                rows={[...details.map((detail) => ({ key: detail.product_id, label: detail.code, values: detail.quantities })), { key: 'total', label: 'TOTAL', values: totalsOf(details), strong: true }]}
              />
            </PageCard>
          </>
        ) : null}
      </FormScroll>

      <FormFooter>
        <View style={styles.buttons}>
          {step > 0 ? <Button variant="light" icon="arrow-left" title="Atrás" style={{ flex: 1 }} onPress={() => go(step - 1)} disabled={saving} /> : null}
          {step < STEPS.length - 1 ? (
            <Button variant="save" icon="arrow-right" iconRight title="Siguiente" style={{ flex: 2 }} onPress={() => go(step + 1)} disabled={missing[step]} />
          ) : (
            <Button variant="save" icon="save" title="Guardar pedido" style={{ flex: 2 }} loading={saving} disabled={reach < step} onPress={save} />
          )}
        </View>
      </FormFooter>

      {asked ? (
        <DetailSheet
          headquarterId={headquarter.id}
          warehouses={warehouses}
          references={references}
          detail={asked.detail}
          warehouseId={warehouseId}
          taken={details.map((detail) => detail.product_id)}
          summary={asked.detail ? undefined : `El pedido lleva ${summary}.`}
          initialErrors={detailErrors[asked.detail?.product_id]}
          onSubmit={saveDetail}
          onClose={() => setAsked(null)}
        />
      ) : null}
    </FormScreen>
  )
}

/** Carga los clientes del vendedor (y la visita) antes de mostrar los pasos; si no puede tomar pedidos, dice por qué. */
const CreateLoader = ({ visitId }) => {
  const router = useRouter()
  const session = useAuth()
  const { headquarter, headquarters, loading } = useHeadquarter()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const seller = isSeller(session.user)
  const allowed = session.can('orders.store') && seller && headquarters.length > 0
  useGateTask(allowed && ((!data && !error) || loading))
  usePageAction('Crear Pedido')

  const load = useCallback(
    () =>
      Promise.all([VisitsService.options(), visitId ? VisitsService.find(visitId) : null])
        .then(([options, found]) => {
          setData({ customers: options.data?.customers ?? [], visit: found?.data?.visit ?? null })
          setError(null)
        })
        .catch((failure) => setError(errorReason(failure, 'No se pudieron cargar tus clientes'))),
    [visitId],
  )

  useEffect(() => {
    if (allowed) load()
  }, [allowed, load])

  const stop = (title, text) => <EmptyState icon="shopping-bag" tint="amber" title={title} text={text} actionLabel="Volver" onAction={() => router.back()} />

  if (!session.can('orders.store')) return stop('Sin permiso', 'Necesitas el permiso de crear pedidos.')
  if (!headquarters.length) return stop('No tienes sedes asignadas', 'El pedido se crea en una sede: pide que te den acceso a la tuya.')
  if (!seller) return stop('No tienes zonas asignadas', 'Los pedidos los toma un vendedor con zonas asignadas. Pide que te asignen las tuyas.')
  if (error) return <ErrorState error={error} onRetry={load} />
  if (!data || !headquarter) return null
  if (!data.customers.length) return stop('No tienes clientes', 'No hay clientes en tus zonas.')
  if (data.visit && !byId(data.customers, visitTarget(data.visit).customer_id)) return stop('El cliente no está en tus zonas', 'No puedes tomarle pedidos al cliente de esta visita.')
  // Al cambiar de sede cambian las bodegas: el pedido empieza de nuevo
  return <CreateForm key={headquarter.id} customers={data.customers} visit={data.visit} headquarter={headquarter} />
}

const OrderCreate = ({ visitId }) => (
  <FormGate>
    <CreateLoader visitId={visitId} />
  </FormGate>
)

export default OrderCreate
