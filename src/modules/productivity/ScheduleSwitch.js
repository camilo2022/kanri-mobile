import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { useToast } from '../../context/ToastContext'
import ProductivityService from '../../services/productivity.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Spinner from '../../components/Spinner'
import ChainSchedule from './ChainSchedule'
import ShiftSchedule from './ShiftSchedule'
import { programsChain } from './processWorkstations'
import { errorMessage } from './scheduleModel'

const makeStyles = (t) => ({
  center: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  centerText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
})

/**
 * Elige la pantalla de programación como ScheduleProductivity.js de la web: si el proceso del turno se mide por lote y
 * sus subprocesos van en secuencia (Corte) se programa en cadena (ChainSchedule); si no, puesto por puesto (ShiftSchedule).
 * Para saberlo hace falta el proceso con sus subprocesos y operaciones, que solo trae GET /productivity/find/{id}, así
 * que se consulta el turno completo (el del listado no los trae).
 *
 * @param {string} id - Turno (productivity.id)
 * @param {Object} [shift] - Turno del listado (solo se usa si no se puede consultar el completo)
 * @param {string} [processName]
 */
const ScheduleSwitch = ({ id, shift: listed, processName }) => {
  const styles = useStyles(makeStyles)
  const toast = useToast()
  const [shift, setShift] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    ProductivityService.find(id)
      .then((response) => active && setShift(response.data?.productivity ?? null))
      .catch((error) => {
        if (!active) return
        toast.error(errorMessage(error, 'No se pudo consultar el turno'))
        setFailed(true)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  if (!shift && !failed) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CONSULTANDO EL TURNO...</Text>
        </Spinner>
      </View>
    )
  }

  const current = shift ?? listed
  if (shift && programsChain(shift.model)) return <ChainSchedule id={id} shift={shift} processName={processName} />
  return <ShiftSchedule id={id} shift={current} processName={processName} />
}

export default ScheduleSwitch
