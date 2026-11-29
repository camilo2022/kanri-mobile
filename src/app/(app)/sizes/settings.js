import CollectionSettings from '../../../modules/collections/CollectionSettings'

// Configurar tallas (/sizes/settings): regex y mensaje del nombre, la descripción y el código (sizes/Settings.js de la web).
// Es la misma pantalla de la configuración de colecciones, sobre PUT /sizes/setting/{id}
// Lo que explica el backend (PUT /sizes/setting): las reglas solo aplican a tallas de producto terminado y {talla} se
// reemplaza por el código enviado
const HINT =
  'Estas reglas solo se revisan en las tallas de producto terminado. En el nombre y la descripción puedes usar {talla}, que se reemplaza por el código (por ejemplo /^T{talla}$/). Un regex vacío deja ese campo sin revisión.'

const SizeSettingsScreen = () => <CollectionSettings base="/sizes" title="Configurar Tallas" plural="las tallas" hint={HINT} />

export default SizeSettingsScreen
