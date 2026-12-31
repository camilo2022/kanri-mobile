import { useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import SearchInput from '../../components/SearchInput'
import { useFormKeyboard } from '../../components/FormScreen'
import { matchesWords } from './workstationModel'

const LIMIT = 20

const makeStyles = (t) => ({
  box: { gap: 8 },
  hint: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, lineHeight: 19 },
})

/**
 * Buscador que solo muestra coincidencias al escribir: con menos de `min` letras no busca (muestra `idle`, si hay).
 * Las opciones ya vienen con la referencia o el puesto (como los selectores de la web), así que se filtran aquí mismo.
 *
 * @param {Array} items
 * @param {Function} textOf - (item) => texto en el que se busca
 * @param {number} min - Letras para empezar a buscar
 * @param {Function} render - (item) => fila
 * @param {React.ReactNode} [idle] - Lo que se ve mientras no se busca
 */
const SearchResults = ({ items, textOf, min, render, placeholder, empty, idle = null }) => {
  const styles = useStyles(makeStyles)
  const [search, setSearch] = useState('')
  const box = useRef(null)
  // Con el teclado abierto, las coincidencias se llevan a la vista
  const reveal = useFormKeyboard()?.reveal
  const searching = search.length >= min
  useEffect(() => {
    if (searching) reveal?.(box.current)
  }, [search, searching, reveal])

  const found = searching ? items.filter((item) => matchesWords(textOf(item), search)) : []
  return (
    <View ref={box} collapsable={false} style={styles.box}>
      <SearchInput placeholder={placeholder} delay={150} onSearch={setSearch} />
      {searching ? (
        <>
          {found.slice(0, LIMIT).map(render)}
          {found.length > LIMIT ? <Text style={styles.hint}>Hay {found.length - LIMIT} más: sigue escribiendo para afinar.</Text> : null}
          {!found.length ? <Text style={styles.hint}>{empty}</Text> : null}
        </>
      ) : (
        <>
          <Text style={styles.hint}>Escribe al menos {min} letras para buscar.</Text>
          {idle}
        </>
      )}
    </View>
  )
}

export default SearchResults
