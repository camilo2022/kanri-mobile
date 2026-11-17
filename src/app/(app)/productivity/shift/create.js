import { useRouteParams } from '../../../../navigation/params'
import ShiftForm from '../../../../modules/productivity/ShiftForm'

// Programar un turno nuevo del proceso que llega en el parámetro `process` (por memoria)
const ProductivityShiftCreate = () => {
  const { process: processId } = useRouteParams([])
  return <ShiftForm processId={processId} />
}

export default ProductivityShiftCreate
