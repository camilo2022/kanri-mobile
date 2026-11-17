import { useTheme } from '../../theme/ThemeContext'
import StatusPill from '../../components/StatusPill'
import { STATUS, statusLabel, statusTone } from './sheetModel'

/** Colores de fondo/texto de cada estado (para fichas de proceso y barras), tomados del tema. */
export const useStatusColors = () => {
  const { theme } = useTheme()
  return (status) => {
    switch (status) {
      case STATUS.APPROVED:
        return { bg: theme.successSoft, fg: theme.successDark, bar: theme.success }
      case STATUS.REVIEW:
        return { bg: theme.infoSoft, fg: theme.isDark ? theme.blue : theme.blueAccent, bar: theme.blue }
      case STATUS.CANCELLED:
        return { bg: theme.dangerSoft, fg: theme.dangerDark, bar: theme.danger }
      case STATUS.PENDING:
        return { bg: theme.warningSoft, fg: theme.warningDark, bar: theme.warning }
      default:
        return { bg: theme.gray100, fg: theme.gray600, bar: theme.gray400 }
    }
  }
}

/** Etiqueta del estado de una ficha con el StatusPill del patrón móvil. */
const StatusBadge = ({ status }) => <StatusPill label={statusLabel(status)} tone={statusTone(status)} />

export default StatusBadge
