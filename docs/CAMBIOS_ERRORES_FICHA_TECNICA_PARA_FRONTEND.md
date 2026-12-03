# Ficha técnica: errores de validación y archivos (para llevarlos a la web)

Para quien mantiene el frontend web. Es lo que cambió en la app móvil al guardar (crear/editar) la ficha técnica y al
subir fotos y archivos. Las rutas son `POST /technical_sheets/store` y `/technical_sheets/update/{id}`; las reglas están
en `TechnicalSheetStoreRequest` y `TechnicalSheetUpdateRequest` del backend.

## 1. Cómo llegan los errores (422)

El backend responde `{ message, attributes, errors }`. Las claves de `errors` no usan todas el mismo índice:

| Clave | Índice | Ejemplo |
| --- | --- | --- |
| `technical_sheet_details.{model_id}.settings.dinamic.values.{fila}.{campo}` | **id del proceso, subproceso u operación** | error de una celda |
| `technical_sheet_details.{model_id}.settings.static.values.{campo}` | id del modelo | error de una celda estática |
| `technical_sheet_details.{model_id}.settings.dinamic.values` | id del modelo | "debe agregar al menos una fila" |
| `technical_sheet_details.{model_id}` | id del modelo | error de secuencia (`sheetSequenceErrors`) |
| `technical_sheet_details.{n}` | **posición `n` en la lista enviada** | "No se puede agregar X: Y está Aprobado." |
| `technical_sheet_details` | sin índice | "No se puede quitar X de la ficha: está Aprobado." |
| `supply.{id}` / `supplies.{n}` | id del tipo / posición | insumos |

El caso a tener en cuenta está en `TechnicalSheetUpdateRequest::withValidator`: el bloque "A un proceso o subproceso
Aprobado no se le agregan…" usa `foreach (... as $id => $detail)`, o sea la **posición** en la lista, mientras que el
resto usa `$detail['model_id']`. Como la web envía `technical_sheet_details` con `Object.values(details).map(...)`, ese
error llega con un número que no es el id del modelo, y la pantalla puede marcar otro puesto (o ninguno). Los errores
de quitar (`technical_sheet_details` sin índice) tampoco dicen a qué puesto pertenecen.

**Sugerencia de backend:** indexar esos dos errores por `$detail['model_id']` (como los demás). Con eso la web y la app
los ubican sin adivinar.

## 2. Qué hace la app móvil

- **Mensaje escrito donde está el error**, además del borde rojo y el icono:
  - bajo el valor de la celda (tabla dinámica y estática);
  - bajo el título de la tabla (errores como "debe agregar al menos una fila");
  - bajo el nombre del proceso, subproceso u operación ("No se puede guardar: …").
- **Desplazamiento automático** hasta el primer puesto con errores, y su bloque se abre.
- **Lista al final de la pantalla** con cada error y su campo (`attributes[clave]`, o la clave si no hay nombre), por si
  alguno no se pudo ubicar.
- **Ubicar errores sin id:** los de `technical_sheet_details` sin índice o con número de posición se buscan por el
  **nombre** del proceso, subproceso u operación dentro del mensaje, y se cuelgan del primero que aparezca
  (`locateErrors` en `src/modules/technicalSheets/sheetModel.js`). Si el nombre no aparece, queda en la lista del final.
  Es un apoyo: si el backend los indexa por `model_id` (punto 1) ya no hace falta.

## 3. Fotos y archivos: sin validar al elegirlos

Antes la app comprobaba el peso y el tipo al elegir la foto (por ejemplo "máximo 2 MB"), antes de pulsar Guardar. Se
quitó: **la validación es solo del backend**, al enviar la petición, y su error sale en el formulario.

Reglas del backend que siguen vigentes: fotos `image`, `max:2048` KB y `dimensions:max_width/max_height`; el nombre de la
foto de la ficha debe ser `<código>-D` / `<código>-T`; PDF del certificado de proveedores y de trazos, hasta 10 MB.
Si la web valida el peso al elegir el archivo, conviene revisar que no bloquee antes de enviar.

## 4. Otros cambios del mismo grupo (por si aplican en la web)

- La hoja de selección ("Cerrar") y el menú de acciones tienen el botón **Cerrar rojo**.
- Observación y Descripción: la app tenía un fallo de estilo que las dejaba con letra negra en modo oscuro y sin ancho
  completo (había que tocar sobre el texto para enfocar). Era solo de la app móvil.
