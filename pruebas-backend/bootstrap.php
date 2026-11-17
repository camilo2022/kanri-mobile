<?php

/**
 * Arranque de las pruebas: carga el autoload del backend (solo lectura) y registra el espacio de nombres de estas
 * pruebas. Para apuntar a otra copia del backend: variable de entorno KANRI_BACKEND.
 */
$backend = getenv('KANRI_BACKEND') ?: 'C:/laragon/www/kanri-backend';

require $backend . '/vendor/autoload.php';

spl_autoload_register(function (string $class) {
    $prefix = 'PruebasBackend\\';
    if (str_starts_with($class, $prefix)) {
        $file = __DIR__ . '/tests/' . str_replace('\\', '/', substr($class, strlen($prefix))) . '.php';
        if (is_file($file)) {
            require $file;
        }
    }
});

// El código del backend se carga desde su carpeta (rutas relativas como storage/ y bootstrap/cache)
chdir($backend);
