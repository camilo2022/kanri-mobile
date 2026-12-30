import AreasService from '../../services/areas.service'
import CompensationFundsService from '../../services/compensation_funds.service'
import HealthEntitiesService from '../../services/health_entities.service'
import PensionFundsService from '../../services/pension_funds.service'
import RiskManagersService from '../../services/risk_managers.service'
import { processesService } from '../../services/processes.service'
import { catalogOptions } from '../../hooks/useListFilters'

/** Filtros por columna de empleados (employees/List.js de la web; claves de Employee::filterable_columns()). */
const SOURCES = {
  area: { service: AreasService, list: 'areas' },
  risk_manager: { service: RiskManagersService, list: 'risk_managers' },
  health_entity: { service: HealthEntitiesService, list: 'health_entities' },
  pension_fund: { service: PensionFundsService, list: 'pension_funds' },
  compensation_fund: { service: CompensationFundsService, list: 'compensation_funds' },
}

const option = (item, ...parents) => ({ label: [...parents, item].map((part) => part.name).join(' · '), value: item.id })

const positionOptions = async () => {
  const response = await AreasService.all()
  return response.data.areas.flatMap((area) => (area.positions ?? []).map((position) => option(position, area)))
}

// El puesto es el último nivel que exista: el proceso, su subproceso o la operación
const workstationOptions = async () => {
  const response = await processesService.all()
  return response.data.processes.flatMap((process) => {
    if (!process.subprocesses?.length) return [option(process)]
    return process.subprocesses.flatMap((subprocess) =>
      subprocess.operations?.length ? subprocess.operations.map((operation) => option(operation, process, subprocess)) : [option(subprocess, process)],
    )
  })
}

export const employeeFilters = {
  title: 'Filtrar Empleados',
  fields: [
    { key: 'area', label: 'Área' },
    { key: 'position', label: 'Cargo' },
    { key: 'workstation', label: 'Puesto de trabajo' },
    { key: 'risk_manager', label: 'ARL' },
    { key: 'health_entity', label: 'EPS' },
    { key: 'pension_fund', label: 'Fondo de pensión' },
    { key: 'compensation_fund', label: 'Caja de compensación' },
  ],
  fetchOptions: (key) => {
    if (key === 'position') return positionOptions()
    if (key === 'workstation') return workstationOptions()
    return catalogOptions(SOURCES[key].service, SOURCES[key].list)
  },
}
