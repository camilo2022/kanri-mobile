import LevelRanges from '../../../modules/levels/Ranges'
import { useRouteParams } from '../../../navigation/params'

// Rangos de un nivel (/levels/ranges). `childId` es el registro y llega por memoria (ver navigation/params.js)
const LevelRangesScreen = () => {
  const { childId } = useRouteParams(['childId'])
  return childId ? <LevelRanges id={childId} /> : null
}

export default LevelRangesScreen
