import { ScrollView } from 'react-native'
import useHeadquarter from '../hooks/useHeadquarter'
import { MenuHeader, MenuItem } from './DropdownMenu'

/**
 * Sedes del usuario para elegir con cuál trabaja (header/HeadquarterSelect.js de la web), dentro de un `DropdownMenu`. Solo
 * sale si tiene sedes asignadas.
 *
 * @param {Function} onPick - Se llama al tocar una sede (para cerrar el menú)
 */
const HeadquarterItems = ({ onPick }) => {
  const { headquarters, headquarter, select } = useHeadquarter()
  if (!headquarters.length) return null
  return (
    <>
      <MenuHeader title="Sede en uso" />
      <ScrollView style={{ flexGrow: 0, maxHeight: 220 }} showsVerticalScrollIndicator={false}>
        {headquarters.map((item) => (
          <MenuItem
            key={item.id}
            icon="storefront-outline"
            label={[item.name, item.enterprise?.name].filter(Boolean).join(' · ')}
            active={item.id === headquarter?.id}
            onPress={() => {
              if (item.id !== headquarter?.id) select(item.id)
              onPick()
            }}
          />
        ))}
      </ScrollView>
    </>
  )
}

export default HeadquarterItems
