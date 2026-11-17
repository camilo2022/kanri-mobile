<?php

namespace PruebasBackend\Feature;

use PruebasBackend\BackendTestCase;

/** Forma y calidad de las respuestas de error: código correcto, JSON, español y estructura consistente. */
class ErrorHandlingTest extends BackendTestCase
{
    public function test_una_ruta_que_no_existe_responde_404_en_json(): void
    {
        $this->actingAsAdmin();
        $this->getJson('/api/no-existe')->assertStatus(404)->assertJsonStructure(['message']);
    }

    public function test_el_mensaje_de_ruta_inexistente_esta_en_espanol(): void
    {
        $this->actingAsAdmin();
        $mensaje = (string) $this->getJson('/api/no-existe')->json('message');
        $this->assertDoesNotMatchRegularExpression('/\b(The|route|could not|not supported)\b/i', $mensaje, "Mensaje en inglés: «{$mensaje}»");
    }

    public function test_un_metodo_incorrecto_responde_405_en_espanol(): void
    {
        $this->actingAsAdmin();
        $res = $this->getJson('/api/genders/store');
        $res->assertStatus(405);
        $this->assertDoesNotMatchRegularExpression('/\b(The|method|supported)\b/i', (string) $res->json('message'), 'Mensaje en inglés: «' . $res->json('message') . '»');
    }

    public function test_consultar_o_modificar_un_id_inexistente_responde_404(): void
    {
        $this->actingAsAdmin();
        $obtenidos = [
            'GET find' => $this->getJson('/api/genders/find/999999999')->getStatusCode(),
            'PUT update' => $this->putJson('/api/genders/update/999999999', ['name' => 'ZZ', 'description' => 'ZZ'])->getStatusCode(),
            'DELETE delete' => $this->deleteJson('/api/genders/delete/999999999')->getStatusCode(),
            'PATCH restore' => $this->patchJson('/api/genders/restore/999999999')->getStatusCode(),
        ];
        $this->assertSame(
            array_fill_keys(array_keys($obtenidos), 404),
            $obtenidos,
            'Un registro que no existe debe responder 404 en todas las acciones. Se obtuvo: ' . json_encode($obtenidos)
        );
    }

    public function test_todas_las_respuestas_de_error_tienen_un_mensaje_en_el_mismo_lugar(): void
    {
        $this->actingAsAdmin();
        $respuestas = [
            '401' => (function () {
                $this->app['auth']->forgetGuards();

                return $this->withHeaders(['Authorization' => 'Bearer x'])->getJson('/api/auth/user');
            })(),
        ];
        $this->actingAsAdmin();
        $respuestas['404 ruta'] = $this->getJson('/api/no-existe');
        $respuestas['404 registro'] = $this->getJson('/api/genders/find/999999999');
        $respuestas['422'] = $this->postJson('/api/genders/store', []);
        $this->actingAsUserWithoutPermissions();
        $respuestas['403'] = $this->getJson('/api/genders/all');

        $sinMensajeArriba = [];
        foreach ($respuestas as $nombre => $res) {
            if (!is_string($res->json('message'))) {
                $sinMensajeArriba[] = $nombre . ' (claves: ' . implode(',', array_keys((array) $res->json())) . ')';
            }
        }
        $this->assertSame([], $sinMensajeArriba, "Estas respuestas no traen `message` (texto) en la raíz del JSON:\n  - " . implode("\n  - ", $sinMensajeArriba));
    }

    public function test_los_errores_de_validacion_traen_los_mensajes_por_campo(): void
    {
        $this->actingAsAdmin();
        $this->postJson('/api/genders/store', [])
            ->assertStatus(422)
            ->assertJsonStructure(['message', 'errors' => ['name', 'description']]);
    }
}
