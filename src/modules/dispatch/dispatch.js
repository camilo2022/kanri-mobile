import { personName } from '../../utils/personName'

/** Estados, textos y reglas de una orden de despacho, compartidos por la lista, la ficha, el alistamiento y el empaque. */
export const STATUS_TONES = {
  Preparando: 'purple',
  Alistando: 'orange',
  Empacando: 'warning',
  Facturando: 'info',
  Despachado: 'success',
  Cancelado: 'gray',
}
export const STATUSES = Object.keys(STATUS_TONES)

export const LINE_TONES = {
  Preparado: 'purple',
  Alistado: 'orange',
  Empacado: 'warning',
  Facturado: 'info',
  Despachado: 'success',
  Pendiente: 'gray',
  Cancelado: 'danger',
}

export const PICKING_TONES = { Pendiente: 'orange', 'En revisión': 'purple', Aprobado: 'success', Cancelado: 'gray' }

export const SYSTEMS = [
  { value: 'siesa', label: 'Siesa' },
  { value: 'tns', label: 'Visual TNS' },
  { value: 'kanri', label: 'Kanri' },
]
export const systemLabel = (system) => SYSTEMS.find((item) => item.value === system)?.label ?? system

/** Nombre de quien hizo un paso (los usuarios llegan con su empleado y persona). */
export const userName = (user) => personName(user?.employee?.person) || user?.username || null

/** «001 - SUCURSAL». */
export const branchName = (branch) => [branch?.code, branch?.name].filter(Boolean).join(' - ')

export const unitsText = (units) => `${Number(units).toLocaleString('es-CO')} ${Number(units) === 1 ? 'unidad' : 'unidades'}`

export const invoicesOf = (order) => order.settings?.invoices ?? []
export const invoiceNumber = (invoice) => `${invoice.prefix ?? ''}${invoice.number ?? ''}`

/** Tallas (en su orden) de unas filas de cantidades `{ size_id, size, … }`, sin repetir. */
export const sizesOf = (rows) => [...new Map(rows.map((row) => [row.size_id, { id: row.size_id, name: row.size?.name ?? String(row.size_id) }])).values()].sort((a, b) => a.id - b.id)

/** { talla: unidades } sumando las filas; `key` es la columna que se suma. */
export const unitsBySize = (rows, key = 'quantity') =>
  rows.reduce((units, row) => {
    units[row.size_id] = (units[row.size_id] ?? 0) + Number(row[key] ?? 0)
    return units
  }, {})

export const sumOf = (rows, key = 'quantity') => rows.reduce((total, row) => total + Number(row[key] ?? 0), 0)

// Los pasos de la orden, en orden; de Facturando se muestra también cuándo se registraron las facturas
const STEPS = [
  { status: 'Preparando', icon: 'clipboard', by: 'created_by', at: 'created_at' },
  { status: 'Alistando', icon: 'check-square', by: 'picking_by', at: 'picking_at' },
  { status: 'Empacando', icon: 'package', by: 'packing_by', at: 'packing_at' },
  { status: 'Facturando', icon: 'file-text', by: 'invoicing_by', at: 'invoicing_at' },
  { status: 'Despachado', icon: 'truck', by: 'dispatched_by', at: 'dispatched_at' },
]

/**
 * Pasos con quién y cuándo. Los que la orden todavía no alcanza no muestran fecha, aunque la tengan: pudo volver a Preparando.
 *
 * @returns {Array<{ status, icon, state: 'done'|'current'|'next', by, at }>}
 */
export const stepsOf = (order) => {
  const cancelled = order.status === 'Cancelado'
  const current = STEPS.findIndex((step) => step.status === order.status)
  const steps = STEPS.map((step, index) => {
    const reached = cancelled ? !!order[step.at] : index <= current
    const state = !reached ? 'next' : index === current && order.status !== 'Despachado' ? 'current' : 'done'
    return { ...step, state, by: reached ? userName(order[step.by]) : null, at: reached ? order[step.at] : null }
  })
  if (!cancelled) return steps
  return [...steps.filter((step) => step.state !== 'next'), { status: 'Cancelado', icon: 'x-circle', state: 'cancelled', by: userName(order.cancelled_by), at: order.cancelled_at }]
}

/** Qué se puede hacer con la orden, según su estado, su alistamiento, su empaque y los permisos (los requests del backend). */
export const actionsOf = ({ can, user }, order) => {
  const { status, picking_order: picking, packing_order: packing } = order
  const invoices = invoicesOf(order)
  const has = (line) => order.details?.some((detail) => detail.status === line)
  const mine = (record) => !!record && record.created_by?.id === user?.id
  const open = !['Despachado', 'Cancelado'].includes(status) && !invoices.length
  const ready = invoices.length > 0 && invoices.every((invoice) => invoice.verified) && !!order.carrier_id && !!order.guide
  const lead = can('picking_orders.lead')
  const seePicking =
    !!picking && (can('picking_orders.find') || lead) && (picking.status === 'Pendiente' ? mine(picking) : picking.status === 'En revisión' ? mine(picking) || lead : true)
  return {
    picking: status === 'Preparando' && has('Preparado') && can('dispatch_orders.picking'),
    preparing: status === 'Alistando' && !picking && has('Alistado') && can('dispatch_orders.preparing'),
    startPicking: status === 'Alistando' && !picking && has('Alistado') && can('picking_orders.store'),
    seePicking,
    packing: status === 'Alistando' && picking?.status === 'Aprobado' && has('Alistado') && can('dispatch_orders.packing'),
    startPacking: status === 'Empacando' && !packing && has('Empacado') && can('packing_orders.store'),
    seePacking: !!packing && can('packing_orders.find') && (packing.status !== 'Pendiente' || mine(packing)),
    invoicing: status === 'Empacando' && packing?.status === 'Aprobado' && has('Empacado') && can('dispatch_orders.invoicing'),
    invoices: status === 'Facturando' && can('dispatch_orders.update'),
    dispatch: status === 'Facturando' && can('dispatch_orders.dispatch'),
    ready,
    label: packing?.status === 'Aprobado' && can('packing_orders.find'),
    cancel: open && can('dispatch_orders.cancel'),
    linePending: open && can('dispatch_orders.details.pending'),
    lineCancel: open && can('dispatch_orders.details.cancel'),
  }
}

/** Las líneas que todavía apartan unidades son las únicas que pasan a pendiente o se cancelan. */
export const isLiveLine = (line) => ['Preparado', 'Alistado', 'Empacado', 'Facturado'].includes(line.status)
