import { useRouteParams } from '../../../../navigation/params'
import ShiftForm from '../../../../modules/productivity/ShiftForm'

// Editar un turno (el proceso se toma del turno). El id llega por memoria (ver navigation/params.js)
const ProductivityShiftEdit = () => {
  const { id } = useRouteParams(['id'])
  return <ShiftForm id={id} />
}

export default ProductivityShiftEdit
