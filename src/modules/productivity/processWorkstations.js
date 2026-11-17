/*
 * Puestos programables de un proceso: port de kanri-frontend/src/utils/processWorkstations.js. Si cambia allá, cámbialo
 * aquí. Se calculan con el `model` del turno (GET /productivity/find/{id}: proceso con subprocesos, operaciones,
 * antecesores y empleados), igual que la web.
 */
const PROCESS = 'App\\Models\\Process'
const SUBPROCESS = 'App\\Models\\Subprocess'
const OPERATION = 'App\\Models\\Operation'
const SEQUENCE = 'sequence'

const measurement = (...levels) =>
  levels.map((level) => level?.settings?.productivity_measurement).find((value) => ['lots', 'units'].includes(value)) ?? null

const isFirstProcess = (process) => !!process.settings?.in_production_order && !(process.before_processes ?? []).length

const isLastChild = (hasNext, parent, flowKey, children) => !hasNext && (parent.settings?.[flowKey] === SEQUENCE || children.length === 1)

const subprocessIsLast = (subprocess, process) =>
  isLastChild((subprocess.after_subprocesses ?? []).length > 0, process, 'subprocess_flow', process.subprocesses ?? [])

const operationIsLast = (operation, subprocess, process) =>
  !(operation.after_subprocesses ?? []).length &&
  isLastChild((operation.after_operations ?? []).length > 0, subprocess, 'operation_flow', subprocess.operations ?? []) &&
  subprocessIsLast(subprocess, process)

const employeesOf = (workstation) =>
  (workstation.employees ?? [])
    .map((employee) => ({
      id: employee.id,
      name: [employee.person?.names, employee.person?.last_names].filter(Boolean).join(' ').trim(),
      document: employee.person?.document,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

const station = (modelType, workstation, group = null) => ({
  model_type: modelType,
  model_id: workstation.id,
  name: workstation.name,
  group,
  employees: employeesOf(workstation),
})

/**
 * ¿El turno de este proceso se programa en cadena? Un proceso que se mide por lote con sus subprocesos en secuencia
 * (Corte): el lote pasa completo de un puesto al siguiente, así que solo se eligen las referencias y su orden y las
 * horas las calcula el sistema (ProductivityDetailService::programsChain del backend). Ya no exige ser el primer proceso.
 */
export const programsChain = (process) => !!process && measurement(process) === 'lots' && process.settings?.subprocess_flow === SEQUENCE

/** Puestos que se programan en un turno de este proceso (por unidades), con sus empleados. */
export const workstationsOf = (process) => {
  if (!process) return []
  const subprocesses = process.subprocesses ?? []
  const first = isFirstProcess(process)
  if (!subprocesses.length) {
    return measurement(process) === 'units' && !first ? [station(PROCESS, process)] : []
  }
  return subprocesses.flatMap((subprocess) => {
    const operations = subprocess.operations ?? []
    if (!operations.length) {
      const programmable = measurement(subprocess, process) === 'units' && !(first && subprocessIsLast(subprocess, process))
      return programmable ? [station(SUBPROCESS, subprocess)] : []
    }
    return operations
      .filter((operation) => measurement(operation, subprocess, process) === 'units' && !(first && operationIsLast(operation, subprocess, process)))
      .map((operation) => station(OPERATION, operation, subprocess.name))
  })
}
