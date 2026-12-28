/**
 * Agrega a las opciones de un select el valor que el registro ya tenía guardado cuando no viene en la lista (el catálogo
 * se desactivó después). Igual que kanri-frontend/src/utils/currentOption.js: al editar se sigue viendo y se conserva.
 *
 * @param {Array<{ label: string, value: any }>} options
 * @param {Object|null} current - Registro guardado (con id)
 * @param {string} [label] - Campo que da el texto
 */
export const withCurrentOption = (options, current, label = 'name') =>
  current?.id && !options.some((option) => String(option.value) === String(current.id))
    ? [...options, { label: String(current[label] ?? ''), value: current.id, item: current }]
    : options

/** Opción «NATURAL» de los tipos de persona: con ella nace elegido el tipo de una persona nueva (como la web). */
export const naturalTypeId = (options) => options.find((option) => option.label?.trim().toUpperCase() === 'NATURAL')?.value ?? null
