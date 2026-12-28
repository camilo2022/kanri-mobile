import { useState } from 'react'
import { ScrollView, useWindowDimensions } from 'react-native'
import PageCard from './PageCard'
import StatusPill from './StatusPill'

/**
 * Filtros plegables sobre un listado. Abiertos ocupan solo una parte de la pantalla y se desplazan por dentro, para que la
 * lista siga a la vista en celulares pequeños.
 *
 * @param {number} active - Cuántos filtros hay puestos
 */
const FilterCard = ({ active, children }) => {
  const { height } = useWindowDimensions()
  const [open, setOpen] = useState(false)
  return (
    <PageCard title="Filtros" open={open} onToggle={() => setOpen((current) => !current)} aside={active ? <StatusPill label={String(active)} tone="info" dot={false} /> : null} style={{ marginBottom: 12 }}>
      <ScrollView style={{ flexGrow: 0, maxHeight: height * 0.36 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </PageCard>
  )
}

export default FilterCard
