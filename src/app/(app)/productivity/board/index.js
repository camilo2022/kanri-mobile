import { useRouteParams } from '../../../../navigation/params'
import ShiftBoardScreen from '../../../../modules/productivity/ShiftBoardScreen'

// Tablero de un turno desde el listado de turnos. El id del turno y el nombre del proceso llegan por memoria
// (ver navigation/params.js): la ruta queda fija en /productivity/board, sin ids
const ProductivityBoard = () => {
  const { id, processName } = useRouteParams(['id'])
  return <ShiftBoardScreen id={id} processName={processName} />
}

export default ProductivityBoard
