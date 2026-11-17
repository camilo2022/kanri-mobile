import { useRouteParams } from '../../../../navigation/params'
import ScheduleSwitch from '../../../../modules/productivity/ScheduleSwitch'

// Programación del turno: en cadena (Corte) o puesto por puesto (procesos por unidades), según el proceso. El id del
// turno, el turno del listado y el nombre del proceso llegan por memoria (ver navigation/params.js): la ruta queda fija
// en /productivity/schedule, sin ids
const ProductivitySchedule = () => {
  const { id, shift, processName } = useRouteParams(['id'])
  return <ScheduleSwitch id={id} shift={shift} processName={processName} />
}

export default ProductivitySchedule
