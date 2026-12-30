import { CATALOGS } from '../modules/catalogs'

/**
 * Del `url` que guarda el backend en cada submódulo (por ejemplo '/areas') a la ruta de la app móvil.
 * Si una url no está aquí, ese módulo todavía no existe en el celular y el menú avisa en vez de navegar.
 * Los catálogos de modules/catalogs.js usan la misma ruta que su url.
 */
export const ROUTES = {
  '/dashboard': '/',
  '/profile': '/profile',
  '/guides': '/guides', // Guías: no está en el menú del backend, se abre desde el menú del avatar
  '/audits': '/audits',
  // Módulos con pantallas propias (cada uno vive en src/app/(app)/<ruta>); hasta que existan, la app muestra "no disponible"
  '/users': '/users',
  '/people': '/people',
  '/employees': '/employees',
  '/trademarks': '/trademarks',
  '/processes': '/processes',
  '/supplier_types': '/supplier_types',
  '/suppliers': '/supplier_types', // el seeder lo llama /suppliers; la web lo sirve en /supplier_types
  '/supply_types': '/supply_types',
  '/management/collections': '/management/collections',
  // Módulos de producción y reportes (cada uno vive en src/app/(app)/<ruta>)
  '/products': '/products',
  '/productivity': '/productivity',
  '/movements': '/movements',
  '/rules': '/rules',
  '/reports': '/reports',
  '/production_schedule': '/production_schedule',
  '/management/production': '/management/production',
  '/dashboards': '/dashboards', // Tableros: tablero hora a hora de los turnos de un proceso
  '/notification_types': '/notification_types', // Eventos: alertas de notificación por evento

  ...Object.fromEntries(Object.keys(CATALOGS).map((key) => [`/${key}`, `/${key}`])),
}

export const resolveRoute = (url) => ROUTES[url] ?? null
