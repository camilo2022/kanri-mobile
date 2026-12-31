/**
 * Opciones de un módulo del menú (`navegation` del backend).
 * - Página directa: `has_submodules === false`, o un módulo sin submódulos que trae su propia `url`
 *   (aunque el backend no mande `has_submodules`). El módulo mismo es la opción.
 * - Carpeta: sus submódulos.
 */
export const isDirectModule = (module) =>
  module.has_submodules === false || ((module.submodules ?? []).length === 0 && !!module.url)

export const moduleOptions = (module) =>
  isDirectModule(module)
    ? [{ id: module.id, name: module.name, icon: module.icon, url: module.url }]
    : (module.submodules ?? [])

/**
 * Módulo que se muestra como un enlace directo: solo la página directa. Un módulo con submódulos siempre se
 * muestra como grupo desplegable, aunque el usuario solo tenga permiso para uno (como el menú de la web).
 */
export const isSingleOption = (module) => isDirectModule(module)

export const optionsCount = (navegation = []) =>
  navegation.reduce((sum, module) => sum + moduleOptions(module).length, 0)
