import { useEffect, useMemo, useState } from 'react'
import { ScrollView, Switch, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import useOptions from '../../hooks/useOptions'
import CitiesService from '../../services/cities.service'
import SubzonesService from '../../services/subzones.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { NAV_SPACE, navInsetOf } from '../../theme/layout'
import Button from '../../components/Button'
import Dots from '../../components/Dots'
import ListRow from '../../components/ListRow'
import PageCard from '../../components/PageCard'
import ParentLabel from '../../components/ParentLabel'
import PickerSheet from '../../components/PickerSheet'
import SearchInput from '../../components/SearchInput'
import Spinner from '../../components/Spinner'
import { SelectField, normalizeSearch } from '../../components/forms'
import { errorReason } from '../../utils/errorReason'
import { LOCATION_LISTS, canAny } from '../../utils/listPermissions'
import { personName } from '../../utils/personName'

/**
 * Ciudades y vendedores de una zona o de una subzona (zones/Cities.js de la web). Las ciudades se marcan con un
 * interruptor, como las tallas de una marca: sin filtro salen las asignadas y, al elegir el departamento, las suyas (solo
 * las de la zona y las que no tienen zona).
 *
 * Si la zona maneja subzonas, al marcar una ciudad se escoge su subzona y solo entonces se guarda, con la ruta de la
 * subzona (el backend la deja también en la zona). Los vendedores son los empleados que tienen asignada la zona (se
 * asignan desde el empleado, no aquí).
 *
 * @param {string|number} id - Zona o subzona
 * @param {string|number} zoneId - La zona: ella misma o la de la subzona
 * @param {Object} service - find, assignCity y removeCity (ZonesService o SubzonesService)
 * @param {'zone'|'subzone'} itemKey - Clave del registro en la respuesta
 * @param {string} perm - 'zones.' o 'subzones.'
 */
const COUNTRIES = { url: '/locations/countries/all', listKey: 'countries', label: 'name' }

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4 },
  center: { alignItems: 'center', paddingVertical: 48 },
  centerText: { fontFamily: font.montserratBold, fontSize: 11, letterSpacing: 1.5, color: t.gray500 },
  text: { fontFamily: font.inter, fontSize: 13, lineHeight: 19, color: t.textMuted },
  count: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  hint: { fontFamily: font.inter, fontSize: 12, lineHeight: 17, color: t.textMuted, marginBottom: 14 },
  list: { marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.border },
  body: { flex: 1 },
  name: { fontFamily: font.montserratSemi, fontSize: 14, color: t.textEmphasis },
  detail: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 1 },
  empty: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },
})

const byName = (a, b) => a.name.localeCompare(b.name)

const Cities = ({ id, zoneId, service, itemKey, perm, label }) => {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const [record, setRecord] = useState(null)
  const [saving, setSaving] = useState(null) // id de la ciudad que se está guardando
  const [search, setSearch] = useState('')
  const [place, setPlace] = useState({ country_id: null, department_id: null })
  const [listed, setListed] = useState({ key: null, cities: [] })
  const [version, setVersion] = useState(0)
  const [choosing, setChoosing] = useState(null) // ciudad a la que se le escoge la subzona

  usePageAction('Ciudades y vendedores')

  useEffect(() => {
    let active = true
    service
      .find(id)
      .then((response) => active && setRecord(response.data?.[itemKey] ?? {}))
      .catch((error) => {
        if (!active) return
        toast.error(errorReason(error, 'No se pudo cargar el registro'))
        router.back()
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const isZone = itemKey === 'zone'
  // La zona maneja subzonas: sus ciudades se guardan con la ruta de la subzona
  const managed = isZone && !!record?.settings?.subzones
  const canLocations = canAny(can, LOCATION_LISTS)
  const canAssign = can(managed ? 'subzones.location.assign' : `${perm}location.assign`)
  const canRemove = can(`${perm}location.remove`)
  const canLeave = can('subzones.location.remove')

  const { options: countries } = useOptions(canLocations ? COUNTRIES : null)
  const departmentSource = useMemo(
    () => (place.country_id ? { url: `/locations/departments/all/${place.country_id}`, listKey: 'departments', label: 'name' } : null),
    [place.country_id],
  )
  const { options: departments } = useOptions(departmentSource)

  // Con departamento, sus ciudades; sin él, los departamentos de las asignadas (de ahí sale la subzona de cada una)
  const wanted = place.department_id ? String(place.department_id) : [...new Set((record?.cities ?? []).map((city) => city.department_id))].sort().join(',')

  useEffect(() => {
    if (!canLocations || !wanted) return
    let active = true
    Promise.all(wanted.split(',').map((department) => CitiesService.all({ zone_id: zoneId, column: 'name', dir: 'asc' }, department)))
      .then((responses) => active && setListed({ key: wanted, cities: responses.flatMap((response) => response.data?.cities ?? []) }))
      .catch((error) => {
        if (!active) return
        setListed({ key: wanted, cities: null })
        toast.error(errorReason(error, 'No se pudieron cargar las ciudades'))
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canLocations, wanted, zoneId, version])

  const loading = canLocations && !!wanted && listed.key !== wanted
  const known = canLocations && !!wanted && !!listed.cities
  const assigned = useMemo(() => new Set((record?.cities ?? []).map((city) => city.id)), [record])

  const rows = useMemo(() => {
    const text = normalizeSearch(search)
    // Sin permiso de ubicaciones, o si la consulta falló, quedan las asignadas tal como las trae el registro
    const source = known ? listed.cities : (record?.cities ?? [])
    return source
      .filter((city) => (place.department_id ? String(city.department_id) === String(place.department_id) : assigned.has(city.id)))
      .filter((city) => normalizeSearch(city.name).includes(text))
      .sort(byName)
  }, [known, listed, record, place.department_id, assigned, search])

  // Deja en pantalla lo que se acaba de guardar
  const apply = (city, on, subzone) => {
    setListed((current) => ({ ...current, cities: current.cities?.map((item) => (item.id === city.id ? { ...item, subzone } : item)) ?? null }))
    setRecord((current) => {
      const others = (current.cities ?? []).filter((item) => item.id !== city.id)
      return { ...current, cities: on ? [...others, city] : others }
    })
  }

  const reload = async () => {
    const response = await service.find(id)
    setRecord(response.data?.[itemKey] ?? {})
    setVersion((current) => current + 1)
  }

  const toggle = async (city) => {
    if (saving) return
    const on = assigned.has(city.id)
    if (!on && managed) {
      setChoosing(city)
      return
    }
    setSaving(city.id)
    try {
      await (on ? service.removeCity(id, city.id) : service.assignCity(id, city.id))
      apply(city, !on, on || isZone ? null : { id: record.id, name: record.name })
      toast.success(on ? 'Ciudad quitada con éxito' : 'Ciudad agregada con éxito')
    } catch (error) {
      toast.error(errorReason(error))
    } finally {
      setSaving(null)
    }
  }

  // Una ciudad está en una sola subzona: para cambiarla primero sale de la que tiene, y con ella también de la zona
  const choose = async (subzoneId) => {
    const city = choosing
    const subzone = record.subzones.find((item) => item.id === subzoneId)
    const previous = city.subzone
    setChoosing(null)
    if (previous?.id === subzoneId) return
    setSaving(city.id)
    let left = false
    try {
      if (previous) {
        await SubzonesService.removeCity(previous.id, city.id)
        left = true
      }
      await SubzonesService.assignCity(subzoneId, city.id)
      apply(city, true, subzone)
      toast.success(previous ? 'Subzona cambiada con éxito' : 'Ciudad agregada con éxito')
    } catch (error) {
      toast.error(left ? `${city.name} salió de ${previous.name}, pero no se pudo guardar en ${subzone.name}: ${errorReason(error)} Revisa cómo quedó y vuelve a marcarla.` : errorReason(error))
      if (left) await reload().catch(() => toast.error('No se pudo recargar la zona: vuelve a abrir esta pantalla.'))
    } finally {
      setSaving(null)
    }
  }

  const cancelChoice = () => {
    setChoosing(null)
    toast.info('Acción cancelada')
  }

  if (!record) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  const total = assigned.size
  // La subzona solo se conoce con la lista de ciudades del departamento
  const canChange = (city) => managed && known && canAssign && (!city.subzone || canLeave)
  // En la pantalla de una subzona, una ciudad de otra subzona se cambia desde la zona
  const elsewhere = (city) => !isZone && !!city.subzone && !assigned.has(city.id)
  const detailOf = (city, on) => {
    if (elsewhere(city)) return `Está en la subzona ${city.subzone.name}: cámbiala desde la zona`
    if (!managed || !on || !known) return null
    return city.subzone ? `Subzona: ${city.subzone.name}` : 'Falta escoger la subzona'
  }

  const emptyText = () => {
    if (search) return 'Ninguna ciudad coincide con la búsqueda'
    if (place.department_id) return 'No hay ciudades de esta zona ni sin zona en el departamento'
    return canLocations && canAssign ? 'Sin ciudades: elige el país y el departamento para marcarlas' : 'Sin ciudades'
  }

  return (
    <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 24 + NAV_SPACE + navInsetOf(insets) }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <ParentLabel label={`${label}: ${record.name}`} style={{ marginBottom: 14 }} />

      <PageCard title="Ciudades">
        <Text style={styles.hint}>
          {`${total} ${total === 1 ? 'ciudad asignada' : 'ciudades asignadas'}.`}
          {managed ? ' Esta zona maneja subzonas: al marcar una ciudad se escoge su subzona.' : ''}
          {canLocations ? '' : ' Para agregar otras necesitas el permiso de listar países.'}
        </Text>
        {canLocations ? (
          <>
            <SelectField icon="globe" label="País" options={countries} value={place.country_id} onChange={(next) => setPlace({ country_id: next, department_id: null })} placeholder="Seleccione un país" clearable />
            <SelectField
              key={`department-${place.country_id ?? 'none'}`}
              icon="map"
              label="Departamento"
              options={departments}
              value={place.department_id}
              onChange={(next) => setPlace((current) => ({ ...current, department_id: next }))}
              disabled={!place.country_id}
              placeholder={place.country_id ? 'Seleccione un departamento' : 'Primero elige el país'}
              clearable
            />
          </>
        ) : null}
        <SearchInput placeholder="Buscar ciudad..." onSearch={setSearch} delay={200} />
        <View style={styles.list}>
          {loading ? (
            <View style={styles.empty}>
              <Dots />
            </View>
          ) : rows.length === 0 ? (
            <View style={styles.empty}>
              <Feather name="inbox" size={32} color={theme.gray400} />
              <Text style={styles.emptyText}>{emptyText()}</Text>
            </View>
          ) : (
            rows.map((city) => {
              const on = assigned.has(city.id)
              const detail = detailOf(city, on)
              return (
                <View key={city.id} style={styles.row}>
                  <View style={styles.body}>
                    <Text style={styles.name}>{city.name}</Text>
                    {detail ? <Text style={styles.detail}>{detail}</Text> : null}
                  </View>
                  {saving === city.id ? <Dots /> : on && canChange(city) ? <Button variant="light" size="sm" title={city.subzone ? 'Cambiar' : 'Escoger'} onPress={() => setChoosing(city)} disabled={!!saving} /> : null}
                  <Switch
                    value={on}
                    onValueChange={() => toggle(city)}
                    disabled={!!saving || elsewhere(city) || !(on ? canRemove : canAssign)}
                    trackColor={{ false: theme.gray300, true: theme.blue }}
                    thumbColor={theme.white}
                    activeThumbColor={theme.white}
                    accessibilityLabel={`Ciudad ${city.name}`}
                  />
                </View>
              )
            })
          )}
        </View>
      </PageCard>

      <PageCard title="Vendedores asignados" aside={<Text style={styles.count}>{record.employees?.length ?? 0}</Text>}>
        {record.employees?.length ? (
          record.employees.map((employee, index) => <ListRow key={employee.id} card={false} first={index === 0} icon="user" index={index} title={personName(employee.person) || `Empleado #${employee.id}`} />)
        ) : (
          <Text style={styles.text}>Sin vendedores asignados.</Text>
        )}
      </PageCard>

      {choosing ? (
        <PickerSheet
          title={`Subzona de ${choosing.name}`}
          text={assigned.has(choosing.id) ? 'Escoge la subzona en la que queda la ciudad.' : `La zona ${record.name} maneja subzonas: escoge la de esta ciudad para guardarla. Si cancelas, queda sin marcar.`}
          options={(record.subzones ?? []).map((subzone) => ({ value: subzone.id, label: subzone.name }))}
          value={choosing.subzone?.id}
          empty="La zona todavía no tiene subzonas: créalas primero en Subzonas."
          onPick={choose}
          onClose={cancelChoice}
        />
      ) : null}
    </ScrollView>
  )
}

export default Cities
