/**
 * Configuración del listado de proveedores de un tipo, que reutiliza CrudList (components/crud/CrudList.js) con el
 * mismo formato de modules/catalogs.js. Datos tomados de kanri-frontend (Suppliers.js, supplierTypes/suppliers/List.js)
 * y del backend (SupplierController: GET /typification/supplier_types/suppliers/all/{supplier_type_id}).
 * El listado de tipos de proveedor tiene su propia pantalla (SupplierTypeList.js) porque muestra etiquetas por `settings`.
 */
export const SUPPLIERS = {
  base: '/typification/supplier_types/suppliers',
  listKey: 'suppliers',
  itemKey: 'supplier',
  perm: 'typification.supplier_types.suppliers.',
  title: 'Proveedores',
  singular: 'Proveedor',
  gender: 'm',
  listIcon: 'truck',
  // `all` no trae persona ni cuenta bancaria; en la tarjeta solo se muestra el código
  fields: [{ key: 'settings.code', label: 'Código', type: 'text' }],
}
