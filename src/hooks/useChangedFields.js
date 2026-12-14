import { useCallback, useState } from 'react'
import { changedFields } from '../utils/changedFields'

/**
 * Guarda la copia de `values` al quedar listo el formulario (`ready`: al terminar de cargar el registro) y devuelve
 * `changes(values, toPayload?)` con solo las llaves que cambiaron respecto a esa copia (edición parcial). Si el cuerpo
 * que se manda tiene otra forma que el formulario, `toPayload` arma ese cuerpo y se aplica igual a la copia guardada.
 */
const useChangedFields = (values, ready = true) => {
  const [base, setBase] = useState(null)
  // Se fija durante el render en que queda listo (mismo patrón que useDirty)
  if (ready && base === null) setBase(JSON.parse(JSON.stringify(values ?? {})))
  return useCallback(
    (current, toPayload) => {
      const saved = base ?? {}
      return toPayload ? changedFields(toPayload(current), toPayload(saved)) : changedFields(current ?? {}, saved)
    },
    [base],
  )
}

export default useChangedFields
