import { useEffect, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import WorkstationService from '../../services/workstation.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import EmptyState from '../../components/EmptyState'
import PressableScale from '../../components/PressableScale'
import Reveal from '../../components/Reveal'
import Spinner from '../../components/Spinner'
import { errorMessage } from './workstationModel'

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  intro: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  card: { backgroundColor: t.navy, borderRadius: radius.card, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, ...cardShadow },
  body: { flex: 1, gap: 2 },
  name: { fontFamily: font.montserratBold, fontSize: 16, color: t.onBrand },
  detail: { fontFamily: font.inter, fontSize: 13, color: t.onBrandMuted },
  center: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
})

/**
 * Mis puestos (MyWorkstations.js de la web, `/productivity?station=mine`): los puestos del usuario según su
 * programación o su puesto asignado (GET /productivity/details/workstation/mine), para elegir en cuál trabajar. Nunca
 * abre uno solo: siempre se entra con un toque. Sin ninguno, avisa que le pidan al líder que lo programe.
 */
const MyWorkstations = () => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const router = useRouter()
  const { can } = useAuth()
  const [workstations, setWorkstations] = useState(null)
  const [error, setError] = useState(null)

  usePageAction('Registrar Trabajo')

  // Vuelve a la entrada de Productividad aunque se haya llegado desde la vista de un puesto
  const back = () => router.dismissTo('/productivity')
  const choose = (token) => router.replace({ pathname: '/productivity/workstation', params: { token } })

  useEffect(() => {
    if (!can('productivity.workstation')) return
    let active = true
    WorkstationService.mine().then((response) => {
      if (!active) return
      if (!response.success) {
        setError(errorMessage(response.error, 'No se pudieron cargar tus puestos.'))
        setWorkstations([])
        return
      }
      // Primero los de su programación (traen la hora) y luego los de su puesto fijo que no estén ya
      const { workstations: scheduled, own } = response.data
      setWorkstations([...scheduled, ...own.filter((item) => !scheduled.some((row) => row.token === item.token))])
    })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!can('productivity.workstation')) {
    return <EmptyState icon="lock" tint="amber" title="Sin permiso" text="No tienes permiso para registrar trabajo en los puestos." />
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {workstations === null ? (
        <View style={styles.center}>
          <Spinner />
          <Text style={styles.centerText}>CARGANDO TU PUESTO...</Text>
        </View>
      ) : workstations.length ? (
        <>
          <Text style={styles.intro}>¿En qué puesto vas a trabajar?</Text>
          {workstations.map((workstation, index) => (
            <Reveal key={workstation.token} index={index}>
              <PressableScale style={styles.card} onPress={() => choose(workstation.token)} accessibilityRole="button" accessibilityLabel={`Trabajar en ${workstation.name}`}>
                <Feather name="tool" size={26} color={theme.onBrand} />
                <View style={styles.body}>
                  <Text style={styles.name}>{workstation.name}</Text>
                  {workstation.path ? <Text style={styles.detail}>{workstation.path}</Text> : null}
                  {workstation.start ? <Text style={styles.detail}>Desde las {workstation.start}</Text> : null}
                </View>
                <Feather name="chevron-right" size={20} color={theme.onBrandMuted} />
              </PressableScale>
            </Reveal>
          ))}
        </>
      ) : (
        <EmptyState
          icon="alert-triangle"
          tint="amber"
          title="No tienes un puesto de trabajo asignado"
          text={error ?? 'Pide al líder que te programe o que asocie tu empleado a un puesto de trabajo.'}
        />
      )}
      <Button variant="light" icon="arrow-left" title="Volver" onPress={back} />
    </ScrollView>
  )
}

export default MyWorkstations
