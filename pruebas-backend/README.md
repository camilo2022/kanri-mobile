# Pruebas del backend de KANRI (PHPUnit)

Estas pruebas viven aquí, **fuera** de `kanri-backend`, y no modifican nada de él: usan el PHPUnit y el código del backend
(solo lectura) y cada prueba corre dentro de una transacción que se deshace (nunca se usa `RefreshDatabase`).

## Cómo ejecutarlas

```
php C:/laragon/www/kanri-backend/vendor/bin/phpunit -c C:/laragon/www/kanri-mobile/pruebas-backend/phpunit.xml --testdox
```

Una sola clase: `... phpunit -c .../phpunit.xml --filter AuthenticationTest`.
Para apuntar a otra copia del backend: variable de entorno `KANRI_BACKEND`.

## Qué cubren

| Archivo | Qué comprueba |
|---|---|
| `AuthenticationTest` | Validación del login, correos que no se revelan, límite de intentos, cierre de sesión por token, 401 |
| `ErrorHandlingTest` | 404/405 en JSON y en español, 404 para ids inexistentes, estructura común de los errores |
| `InputValidationTest` | Campos vacíos, largos, arreglos, duplicados, HTML/bytes nulos, `per_page`, columnas de orden, doble envío de roles/permisos |
| `RouteMatrixTest` | Sobre TODAS las rutas de la API: 401 sin sesión, 403 sin permisos, nunca 500 con datos vacíos / ids inexistentes / parámetros inválidos |
| `BugsReportadosTest` | Lo del documento «BUGS POR CORREGIR» que se puede comprobar en el backend |

Una prueba que falla describe un comportamiento incorrecto del backend (no un fallo de la prueba).
