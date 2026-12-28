import BranchesService from '../../services/branches.service'
import EmployeesService from '../../services/employees.service'
import { personName } from '../../utils/personName'

/** Opciones y textos que comparten el listado y el formulario de presupuestos. */

// Permisos con los que el backend deja leer las colecciones y las marcas (CollectionAllRequest y TrademarkAllRequest)
const SHARED_LISTS = [
  'workflow.processes.settings',
  'workflow.processes.subprocesses.settings',
  'workflow.processes.subprocesses.operations.settings',
  'management.collections.save',
  'management.production.save',
  'supply_types.supplies.store',
  'supply_types.supplies.update',
  'technical_sheets.store',
  'technical_sheets.update',
  'technical_sheets.transformations.store',
  'technical_sheets.transformations.update',
]
export const COLLECTION_LISTS = ['collections.all', ...SHARED_LISTS]
export const TRADEMARK_LISTS = [
  'trademarks.all',
  'trademarks.store',
  'trademarks.update',
  'rules.store',
  'rules.update',
  'products.store',
  'products.update',
  'products.all',
  'technical_sheets.production_orders.store',
  'technical_sheets.production_orders.update',
  ...SHARED_LISTS,
]

export const branchLabel = (branch) => [[branch?.code, branch?.name].filter(Boolean).join(' - '), branch?.company?.name].filter(Boolean).join(' · ')

const page = (search, column) => ({ search, per_page: 20, page: 1, column, dir: 'asc' })

export const searchBranches = (with_trashed) => (search) =>
  BranchesService.all({ ...page(search, 'name'), with_trashed }).then((response) => (response.data?.branches ?? []).map((branch) => ({ value: branch.id, label: branchLabel(branch) })))

/** Cada opción trae también las marcas del empleado: son las únicas que admite su presupuesto. */
export const searchSellers = (with_trashed) => (search) =>
  EmployeesService.all({ ...page(search, 'name'), with_trashed }).then((response) =>
    (response.data?.employees ?? []).map((employee) => ({
      value: employee.id,
      label: [personName(employee.person), employee.position?.name].filter(Boolean).join(' · '),
      trademarks: (employee.trademarks ?? []).map((trademark) => ({ value: trademark.id, label: trademark.name })),
    })),
  )
