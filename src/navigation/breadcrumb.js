import { isDirectModule } from './entries'
import { resolveRoute } from './routes'

/**
 * Ruta de migas de la pantalla actual: [Módulo, Submódulo] según el menú del backend (`navegation`) y la ruta abierta.
 * Se muestra como subtítulo del encabezado ("Administración › Áreas").
 */
export const moduleTrail = (pathname, navegation = []) => {
  if (pathname === '/profile') return ['Perfil']
  if (pathname === '/audits') return ['Auditoría']
  if (pathname === '/guides' || pathname.startsWith('/guides/')) return ['Guías']
  for (const module of navegation) {
    if (isDirectModule(module)) {
      const direct = resolveRoute(module.url)
      if (direct && direct !== '/' && (pathname === direct || pathname.startsWith(`${direct}/`))) return [module.name]
      continue
    }
    const submodule = (module.submodules ?? []).find((item) => {
      const route = resolveRoute(item.url)
      return route && route !== '/' && (pathname === route || pathname.startsWith(`${route}/`))
    })
    if (submodule) return [module.name, submodule.name]
  }
  return []
}
