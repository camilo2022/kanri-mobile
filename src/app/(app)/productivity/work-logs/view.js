import { useRouteParams } from '../../../../navigation/params'
import ShiftWorkLogs from '../../../../modules/productivity/ShiftWorkLogs'

// Lo trabajado en un turno (registros de trabajo). El id del turno llega por memoria (ver navigation/params.js)
const ProductivityWorkLogs = () => {
  const { id } = useRouteParams(['id'])
  return <ShiftWorkLogs id={id} />
}

export default ProductivityWorkLogs
