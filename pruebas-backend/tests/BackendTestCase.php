<?php

namespace PruebasBackend;

use App\Models\Permission;
use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Route as RouteFacade;
use Laravel\Sanctum\Sanctum;

/**
 * Base de las pruebas del backend de KANRI.
 *
 * - Usa la base de datos de desarrollo, pero cada prueba corre dentro de una transacción que se deshace (nunca
 *   RefreshDatabase: borraría los datos).
 * - Los usuarios y permisos de cada prueba se arman sobre un usuario existente; los cambios también se deshacen.
 */
abstract class BackendTestCase extends BaseTestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->limpiarBloqueoDeLogin();
    }

    protected function tearDown(): void
    {
        // El contador de intentos del login vive en la caché (no en la base de datos): sin esto, las pruebas dejarían
        // bloqueada la IP local durante 15 minutos
        $this->limpiarBloqueoDeLogin();
        parent::tearDown();
    }

    private function limpiarBloqueoDeLogin(): void
    {
        foreach (['127.0.0.1', '::1'] as $ip) {
            \Illuminate\Support\Facades\RateLimiter::clear('login:' . $ip);
        }
    }

    public function createApplication()
    {
        $backend = getenv('KANRI_BACKEND') ?: 'C:/laragon/www/kanri-backend';
        $app = require $backend . '/bootstrap/app.php';
        $app->make(Kernel::class)->bootstrap();

        return $app;
    }

    /** Usuario con TODOS los permisos (solo dentro de la transacción de la prueba). */
    protected function admin(): User
    {
        $user = User::query()->orderBy('id')->firstOrFail();
        $guards = \Spatie\Permission\Guard::getNames($user)->all();
        $user->syncPermissions(Permission::query()->whereIn('guard_name', $guards)->get());

        return $user->fresh();
    }

    /** El mismo usuario, sin roles ni permisos. */
    protected function userWithoutPermissions(): User
    {
        $user = User::query()->orderBy('id')->firstOrFail();
        $user->syncRoles([]);
        $user->syncPermissions([]);

        return $user->fresh();
    }

    protected function actingAsAdmin(): static
    {
        Sanctum::actingAs($this->admin());

        return $this;
    }

    protected function actingAsUserWithoutPermissions(): static
    {
        Sanctum::actingAs($this->userWithoutPermissions());

        return $this;
    }

    /**
     * Rutas de la API con su método HTTP principal y la URL con valores de relleno en los parámetros.
     *
     * @return array<int, array{method: string, uri: string, url: string, middleware: array<int, string>}>
     */
    protected function apiRoutes(): array
    {
        $router = $this->app['router'];
        $routes = [];
        foreach (RouteFacade::getRoutes() as $route) {
            /** @var Route $route */
            $uri = $route->uri();
            if (!str_starts_with($uri, 'api/')) {
                continue;
            }
            $method = collect($route->methods())->first(fn ($m) => $m !== 'HEAD');
            $routes[] = [
                'method' => $method,
                'uri' => $uri,
                'url' => '/' . $this->fillParameters($uri),
                'middleware' => array_map('strval', $router->gatherRouteMiddleware($route)),
            ];
        }

        return $routes;
    }

    private function fillParameters(string $uri): string
    {
        $uri = preg_replace('/\{[^}]+\?\}/', '', $uri);

        return preg_replace_callback('/\{([^}]+)\}/', function ($m) {
            return preg_match('/uuid|token/i', $m[1]) ? '00000000-0000-0000-0000-000000000000' : '999999999';
        }, rtrim($uri, '/'));
    }

    /** ¿La ruta exige permiso (middleware can:)? */
    protected function requiresPermission(array $route): bool
    {
        return collect($route['middleware'])->contains(fn ($m) => str_contains($m, 'SpatieCheckRoleAndPermission'));
    }

    /** ¿La ruta exige sesión (auth:sanctum)? */
    protected function requiresSession(array $route): bool
    {
        return collect($route['middleware'])->contains(fn ($m) => str_contains($m, 'Authenticate:sanctum'));
    }

    /** Rutas que no se prueban en las matrices (cierran sesión, generan archivos binarios, etc.). */
    protected function isExcluded(array $route): bool
    {
        return (bool) preg_match('#auth/(login|logout)|/pdf|/excel|/export|/import|/up$#', $route['uri']);
    }

    protected function describeFailures(array $failures): string
    {
        return count($failures) . " rutas con problema:\n  - " . implode("\n  - ", array_slice($failures, 0, 40))
            . (count($failures) > 40 ? "\n  ... y " . (count($failures) - 40) . ' más' : '');
    }
}
