# `GET /products/all` agota la memoria: "Se ha producido un error inesperado" al abrir Reasignar curva

Para la desarrolladora (backend y frontend web). Es un hallazgo de revisión: **no se cambió nada** en `kanri-backend` ni en
`kanri-frontend`. Revisado con ambos repositorios al día (backend `feature/back_009` en `c91a77f1`, frontend `main` en
`a09b7ba`) y con una copia local de la base (`orgbless_kanri`, volcado del 4 de diciembre de 2026, 9:43).

## 1. Qué pasa

En la app móvil, **Gestión de producción → colección → lote → Reasignar curva**, al abrir la pantalla sale un aviso rojo:

> Se ha producido un error inesperado, por favor, inténtelo de nuevo más tarde.

y unos segundos después la pantalla termina de cargar. No ocurre siempre: depende de la carga del servidor en ese momento.
La pantalla pide dos cosas a la vez: la colección con sus órdenes (`ProductionManagement find`) y el listado de productos
(`GET /products/all`, sin parámetros) para armar la lista de "órdenes de origen". El aviso viene de la segunda petición.

## 2. Causa

En el backend local, al abrir esa pantalla, `storage/logs/laravel.log` registra:

```
local.ERROR: Allowed memory size of 536870912 bytes exhausted (tried to allocate 1167360 bytes)
  ... vendor/laravel/framework/src/Illuminate/Database/Connection.php:425
```

(512 MB es el `memory_limit` de PHP de este equipo). En el servidor real el mismo fallo llega como respuesta 500 con el
mensaje genérico de arriba.

`ProductController::all` (`app/Http/Controllers/ProductController.php`, líneas 173-208) hace, sin ningún filtro:

```php
Product::with([
    'subcategory' => ['category'],
    'trademark' => ['group', 'sizes'],
    'technical_sheet' => [..., 'technical_sheet_details', 'photo_d', 'photo_t', 'supplies',
        'production_orders' => ['fabric', 'color', 'production_order_details' => ['model', 'production_order_detail_quantities']]],
    'technical_sheets' => [... lo mismo ...],
])
...
$products->paginate($request->integer('per_page', $products->count()));
```

Es decir:
- Si no llega `per_page`, el valor por defecto es `$products->count()`: **todos los productos en una sola página**.
- Por cada producto trae su ficha y además `technical_sheets` (otra vez fichas, con las mismas relaciones), cada una con
  todas sus órdenes, los detalles de cada orden y las cantidades por talla de cada detalle.
- Después `ProductCollection` recorre todo para marcar `in_traceability` y `original`.

Tamaño de la base local (la de producción debe ser parecida o mayor):

| Tabla | Filas |
| --- | --- |
| `products` | 6.723 |
| `technical_sheets` | 6.271 |
| `production_orders` | 5.145 |
| `production_order_details` | 82.750 |
| `production_order_detail_quantities` | 74.358 |

Cargar eso en memoria como modelos Eloquent con sus relaciones supera los 512 MB. Además tarda: la pantalla estuvo más de
40 segundos cargando en local antes de fallar.

## 3. Quién lo llama

- **App móvil:** `Reasignar curva` (`src/app/(app)/management/production/reassign.js`), el formulario de órdenes de producción
  (`ProductionOrderForm.js`, `ProductionOrderReassignSheet.js`) y `TransformationCreateScreen.js` (Reasignar lote). Todos
  llaman `ProductsService.all()` sin parámetros.
- **Web:** `ManagementProduction.js`, `ProductionOrders.js` y `Transformation.js` hacen `await ProductsService.all()` también
  sin parámetros (`fetchProducts`). La web tiene el mismo problema; no es un fallo de cómo la app hace la petición.

## 4. Para qué usan los datos (qué hace falta realmente)

La app solo necesita, para cada **orden que puede dar curva**: el código del producto, el número de lote (`cut`), la curva de
la orden (detalles y cantidades por talla) y las tallas de la marca. Y se descartan:

- productos que no son `original` (los que tienen `technical_sheets` no vacío),
- fichas en estado `Pendiente`,
- órdenes con `in_traceability` (ya empezaron a producirse) y la propia orden que recibe.

(`originOptionsOf`, `src/modules/productionManagement/reassignModel.js`.) El resto de lo que trae `products/all` (fotos,
insumos, detalles de la ficha, `technical_sheets`, etc.) no se usa en esta pantalla.

## 5. Qué debería revisar y corregir la desarrolladora (o su agente)

### Backend (lo principal)

1. **Endpoint liviano para las órdenes de origen** (recomendado). Algo como `GET /production_orders/reassignment_origins`
   (o ampliar `movements/reassignment_options`, que ya existe en `routes/api.php`, línea 337, y revisar si sirve): devuelve
   solo las órdenes que pueden dar curva, ya filtradas en SQL (producto original, ficha no Pendiente, sin trazabilidad,
   distinta de la orden receptora), con `product {id, code, trademark.sizes}`, `cut` y las cantidades por talla. Sin fotos ni
   fichas completas.
2. **`products/all` sin `per_page` no debe devolver todo.** Poner un valor por defecto razonable (por ejemplo 15 o 50) en
   lugar de `$products->count()`, y un máximo menor que 10000 cuando se piden relaciones pesadas. El `max:10000` de
   `ProductAllRequest` (línea 35) permite justo este caso.
3. **Quitar relaciones duplicadas.** `technical_sheet` y `technical_sheets` traen casi lo mismo; `production_orders` con
   `production_order_details` y `production_order_detail_quantities` solo debería cargarse cuando el cliente lo pida
   (por ejemplo `?with=production_orders`) y no en el listado general de productos.
4. **Usar `chunk`/`cursor` o consultas agregadas** si algún proceso necesita recorrer todo (la marca `in_traceability` de
   `ProductCollection` conviene calcularla con una sola consulta por lote de órdenes, no por modelo cargado).
5. **Respuesta de error útil.** Hoy el fallo de memoria sale como "error inesperado" sin pista. Registrar la ruta y la
   duración en el log y, si se detecta un volumen excesivo, responder con un 422 claro ("pide menos registros").
6. **Pruebas sugeridas** (con la base de producción o una copia):
   - `GET /products/all` sin parámetros no debe superar un tiempo y memoria razonables (por ejemplo < 3 s y < 128 MB);
   - el endpoint nuevo devuelve las mismas órdenes que hoy produce `originOptionsOf` para una orden receptora dada;
   - una orden con `in_traceability` o de una ficha Pendiente no aparece como origen.

### Frontend web

1. Cambiar `fetchProducts` de `ManagementProduction.js`, `ProductionOrders.js` y `Transformation.js` para usar el endpoint
   liviano (o paginar y buscar con `search`) en lugar de traer todos los productos al abrir la pantalla.
2. No pedir los productos al montar la página si solo se necesitan al abrir el modal de reasignación (cargar al abrir).
3. Mostrar un mensaje con reintento si la carga falla, en vez de dejar la lista de orígenes vacía en silencio.

## 6. Cómo reproducirlo

1. Con una base grande (producción o copia), iniciar sesión en la app o en la web.
2. App: Gestión de producción → una colección → tocar un lote → **Reasignar curva**. Web: abrir la reasignación de curva de
   una orden.
3. Resultado actual: la petición `GET /products/all` tarda decenas de segundos y a veces responde 500 (memoria agotada).
   Resultado esperado: la lista de órdenes de origen carga en pocos segundos y de forma estable.

Para medirlo directo: `GET /api/products/all` con un token válido y mirar el tiempo, el tamaño de la respuesta y el uso de
memoria de PHP.
