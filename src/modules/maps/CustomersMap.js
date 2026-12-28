import { useCallback, useMemo, useState } from 'react'
import { Text, View } from 'react-native'
import { FieldHint } from '../../components/crud/RecordForm'
import { SelectField } from '../../components/forms'
import GeoMap from '../../components/map/GeoMap'
import useGeoJson from '../../hooks/useGeoJson'
import MapsService from '../../services/maps.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import FilterBar from './FilterBar'
import SideList from './SideList'
import ZoneFields from './ZoneFields'
import { colorAt, count, formatNumber } from './format'

/**
 * Dónde están los clientes (maps/CustomersMap.js de la web): sus sucursales en el mapa y, debajo, cuántos clientes hay por
 * ciudad. Al elegir un cliente, la lista pasa a ser la de sus razones sociales, cada una con el número y el color de sus puntos.
 */
const INITIAL = { zone_id: null, subzone_id: null, customer_id: null, company_id: null, branch_id: null }
const NONE = []
const KINDS = { branch: { label: 'Sucursales', tone: 'info', icon: 'home' } }
const kindOf = () => 'branch'

const toOptions = (items = NONE) => items.map((item) => ({ value: item.id, label: item.name }))
const branchName = (branch) => [branch.code, branch.name].filter(Boolean).join(' - ')

const describe = ({ branch, customer, company, city, address }) => ({
  title: branch,
  lines: [
    { icon: 'users', text: customer },
    { icon: 'briefcase', text: company },
    { icon: 'map-pin', text: [city, address].filter(Boolean).join(' · ') },
  ],
})

const makeStyles = (t) => ({
  status: { fontFamily: font.inter, fontSize: 12, lineHeight: 17, color: t.textMuted, paddingHorizontal: 4 },
  strong: { fontFamily: font.interBold, color: t.textEmphasis },
})

// Los filtros van en cascada. Mientras la zona y el cliente sean los ya aplicados se usan las opciones que trajo el mapa;
// solo al cambiarlos en la hoja se consultan las nuevas
const Fields = ({ draft, change, applied, loaded }) => {
  const same = loaded && ['zone_id', 'subzone_id', 'customer_id'].every((name) => draft[name] === applied[name])
  const fetched = useGeoJson(MapsService.customers, same ? null : { zone_id: draft.zone_id, subzone_id: draft.subzone_id, customer_id: draft.customer_id })
  const data = same ? loaded : fetched.collection
  const company = (data?.companies ?? NONE).find((item) => item.id === draft.company_id)
  return (
    <>
      <ZoneFields zones={data?.zones} value={draft} onChange={(zone_id, subzone_id = null) => change({ ...INITIAL, zone_id, subzone_id })} />
      <SelectField
        icon="users"
        label="Cliente"
        options={toOptions(data?.customers)}
        value={draft.customer_id}
        onChange={(customer_id) => change({ customer_id: customer_id ?? null, company_id: null, branch_id: null })}
        placeholder="Todos los clientes"
        clearable
      />
      {draft.customer_id ? (
        <SelectField
          key={draft.customer_id}
          icon="briefcase"
          label="Razón social"
          options={toOptions(data?.companies)}
          value={draft.company_id}
          onChange={(company_id) => change({ company_id: company_id ?? null, branch_id: null })}
          placeholder="Todas las razones sociales"
          clearable
        />
      ) : null}
      {company ? (
        <SelectField
          key={company.id}
          icon="home"
          label="Sucursal"
          options={company.branches.map((branch) => ({ value: branch.id, label: branchName(branch) }))}
          value={draft.branch_id}
          onChange={(branch_id) => change({ branch_id: branch_id ?? null })}
          placeholder="Todas las sucursales"
          clearable
        />
      ) : null}
      <FieldHint>En el mapa solo salen las sucursales con latitud y longitud; la lista de abajo las cuenta todas.</FieldHint>
    </>
  )
}

const CustomersMap = () => {
  const styles = useStyles(makeStyles)
  const [filters, setFilters] = useState(INITIAL)
  const [sheet, setSheet] = useState(false)
  const map = useGeoJson(MapsService.customers, filters)
  const data = map.collection
  const companies = data?.companies ?? NONE
  const cities = data?.cities ?? NONE
  const summary = data?.summary
  const colored = !!filters.customer_id && companies.length > 0
  const active = Object.values(filters).filter(Boolean).length

  // Cada razón social del cliente elegido tiene un número y un color: los mismos en la lista y en sus puntos
  const pinOf = useMemo(() => {
    if (!colored) return undefined
    const order = new Map(companies.map((item, index) => [item.id, index]))
    return ({ company_id }) => {
      const index = order.get(company_id) ?? 0
      return { color: colorAt(index), icon: index + 1 }
    }
  }, [colored, companies])

  const nameOf = (list, id) => (list ?? NONE).find((item) => item.id === id)?.name
  const zone = (data?.zones ?? NONE).find((item) => item.id === filters.zone_id)
  const company = companies.find((item) => item.id === filters.company_id)
  const filtered = [
    nameOf(data?.customers, filters.customer_id) ?? 'Todos los clientes',
    company?.name,
    company?.branches.filter((branch) => branch.id === filters.branch_id).map(branchName)[0],
    zone?.name,
    nameOf(zone?.subzones, filters.subzone_id),
  ].filter(Boolean)

  const items = useMemo(
    () =>
      colored
        ? companies.map((item, index) => ({
            key: item.id,
            color: colorAt(index),
            mark: index + 1,
            title: item.name,
            lines: item.branches.map((branch) => [branchName(branch), branch.city, branch.located ? null : 'Sin ubicación'].filter(Boolean).join(' · ')),
          }))
        : cities.map((city, index) => ({
            key: index,
            title: city.name ?? 'Sin ciudad',
            lines: [[city.department, count(city.branches, 'sucursal', 'sucursales'), `${formatNumber(city.located)} en el mapa`].filter(Boolean).join(' · ')],
            aside: count(city.customers, 'cliente', 'clientes'),
          })),
    [colored, companies, cities],
  )

  const fields = useCallback((draft, change) => <Fields draft={draft} change={change} applied={filters} loaded={data} />, [filters, data])

  return (
    <>
      <FilterBar open={sheet} onOpen={() => setSheet(true)} onClose={() => setSheet(false)} value={filters} initial={INITIAL} onApply={setFilters} active={active} summary={filtered.join(' · ')} fields={fields} />
      {summary ? (
        <Text style={styles.status} accessibilityLiveRegion="polite">
          <Text style={styles.strong}>{count(summary.located, 'sucursal', 'sucursales')}</Text> en el mapa de {count(summary.customers, 'cliente', 'clientes')}.
          {summary.unlocated > 0 ? <Text style={styles.strong}> {count(summary.unlocated, 'queda', 'quedan')} sin ubicación.</Text> : null}
        </Text>
      ) : null}
      <View style={{ flex: 3 }}>
        <GeoMap
          collection={data?.map}
          loading={map.loading}
          error={map.error}
          onRetry={map.reload}
          fitKey={map.key}
          kinds={KINDS}
          kindOf={kindOf}
          pinOf={pinOf}
          describe={describe}
          legend={!colored}
          label="Mapa de clientes"
          empty={{
            title: 'Ninguna sucursal con ubicación',
            text: 'Una sucursal aparece cuando tiene latitud y longitud: se marcan en el mapa al editarla. La lista de abajo muestra las que hay con estos filtros.',
            compact: true,
          }}
        />
      </View>
      {data ? (
        <View style={{ flex: 2 }}>
          <SideList title={colored ? `Razones sociales de ${nameOf(data?.customers, filters.customer_id) ?? 'el cliente'}` : 'Clientes por ciudad'} items={items} empty="No hay clientes con estos filtros." />
        </View>
      ) : null}
    </>
  )
}

export default CustomersMap
