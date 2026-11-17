<?php

namespace PruebasBackend\Feature;

use PruebasBackend\BackendTestCase;

/**
 * Matrices sobre TODAS las rutas de la API: cada una debe responder con el código correcto aunque la petición venga
 * sin sesión, sin permisos o con datos inválidos. Un 500 en cualquiera de ellas es un error del servidor.
 */
class RouteMatrixTest extends BackendTestCase
{
    public function test_toda_ruta_protegida_responde_401_sin_sesion(): void
    {
        $fallas = [];
        foreach ($this->apiRoutes() as $r) {
            if (!$this->requiresSession($r) || $this->isExcluded($r)) {
                continue;
            }
            $status = $this->json($r['method'], $r['url'], [])->getStatusCode();
            if ($status !== 401) {
                $fallas[] = "{$r['method']} {$r['uri']} → {$status}";
            }
        }
        $this->assertSame([], $fallas, $this->describeFailures($fallas));
    }

    public function test_sin_cabecera_accept_una_ruta_protegida_sigue_respondiendo_401_en_json(): void
    {
        $fallas = [];
        foreach ($this->apiRoutes() as $r) {
            if (!$this->requiresSession($r) || $this->isExcluded($r) || $r['method'] !== 'GET') {
                continue;
            }
            $res = $this->call('GET', $r['url']);
            $esJson = str_contains((string) $res->headers->get('Content-Type'), 'json');
            if ($res->getStatusCode() !== 401 || !$esJson) {
                $fallas[] = "GET {$r['uri']} → {$res->getStatusCode()} " . ($esJson ? 'json' : 'NO json');
                if (count($fallas) >= 5) {
                    break; // basta con mostrar unos ejemplos: es el mismo problema en todas
                }
            }
        }
        $this->assertSame([], $fallas, $this->describeFailures($fallas));
    }

    public function test_un_usuario_sin_permisos_recibe_403_en_toda_ruta_que_exige_permiso(): void
    {
        $this->actingAsUserWithoutPermissions();
        $fallas = [];
        foreach ($this->apiRoutes() as $r) {
            if (!$this->requiresPermission($r) || $this->isExcluded($r)) {
                continue;
            }
            $status = $this->json($r['method'], $r['url'], [])->getStatusCode();
            if ($status !== 403) {
                $fallas[] = "{$r['method']} {$r['uri']} → {$status}";
            }
        }
        $this->assertSame([], $fallas, $this->describeFailures($fallas));
    }

    public function test_enviar_datos_vacios_nunca_provoca_un_error_500(): void
    {
        $this->actingAsAdmin();
        $fallas = [];
        foreach ($this->apiRoutes() as $r) {
            if (!$this->requiresPermission($r) || $this->isExcluded($r) || $r['method'] === 'GET') {
                continue;
            }
            $res = $this->json($r['method'], $r['url'], []);
            if ($res->getStatusCode() >= 500) {
                $fallas[] = "{$r['method']} {$r['uri']} → {$res->getStatusCode()}: " . $this->resumen($res->getContent());
            }
        }
        $this->assertSame([], $fallas, $this->describeFailures($fallas));
    }

    public function test_consultar_o_buscar_un_id_que_no_existe_nunca_provoca_un_error_500(): void
    {
        $this->actingAsAdmin();
        $fallas = [];
        foreach ($this->apiRoutes() as $r) {
            if (!$this->requiresPermission($r) || $this->isExcluded($r) || $r['method'] !== 'GET') {
                continue;
            }
            $res = $this->json('GET', $r['url']);
            if ($res->getStatusCode() >= 500) {
                $fallas[] = "GET {$r['uri']} → {$res->getStatusCode()}: " . $this->resumen($res->getContent());
            }
        }
        $this->assertSame([], $fallas, $this->describeFailures($fallas));
    }

    public function test_los_listados_rechazan_parametros_invalidos_sin_error_500(): void
    {
        $this->actingAsAdmin();
        $variantes = [
            'per_page=-5&with_trashed=true',
            'per_page=0&with_trashed=true',
            'per_page=abc&with_trashed=true',
            'page=-1&per_page=10&with_trashed=true',
            'per_page=99999999999999999999&with_trashed=true',
            'column=id;DROP&dir=asc&with_trashed=true',
            'search[]=x&with_trashed=true',
        ];
        $fallas = [];
        foreach ($this->apiRoutes() as $r) {
            if ($r['method'] !== 'GET' || !$this->requiresPermission($r) || $this->isExcluded($r) || !preg_match('#/all$#', $r['uri'])) {
                continue;
            }
            foreach ($variantes as $query) {
                $res = $this->json('GET', $r['url'] . '?' . $query);
                if ($res->getStatusCode() >= 500) {
                    $fallas[] = "GET {$r['uri']}?{$query} → {$res->getStatusCode()}";
                }
            }
        }
        $this->assertSame([], $fallas, $this->describeFailures($fallas));
    }

    private function resumen(string $body): string
    {
        $d = json_decode($body, true);
        $m = is_array($d) ? ($d['message'] ?? ($d['error']['message'] ?? $d['error'] ?? '')) : strip_tags(substr($body, 0, 80));

        return mb_substr((string) (is_array($m) ? json_encode($m) : $m), 0, 90);
    }
}
