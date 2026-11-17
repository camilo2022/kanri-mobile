<?php

namespace PruebasBackend\Feature;

use PruebasBackend\BackendTestCase;

/** Una misma regla debe decir lo mismo en todos los formularios, y los errores 404/405/401 salen en español. */
class UnifiedMessagesTest extends BackendTestCase
{
    /** @dataProvider formularios */
    public function test_un_campo_obligatorio_dice_siempre_este_campo_es_obligatorio(string $ruta): void
    {
        $this->actingAsAdmin();
        $res = $this->postJson($ruta, []);
        $res->assertStatus(422);

        $mensajes = collect($res->json('errors'))->flatten()->unique()->values()->all();
        $this->assertContains('Este campo es obligatorio.', $mensajes, "{$ruta}: " . json_encode($mensajes, JSON_UNESCAPED_UNICODE));
        foreach ($mensajes as $m) {
            $this->assertNotContains($m, ['Es obligatorio.', 'Es requerido.', 'El campo es obligatorio.'], "{$ruta}: texto distinto para «required»");
        }
    }

    public static function formularios(): array
    {
        return [
            'tallas' => ['/api/sizes/store'], 'géneros' => ['/api/genders/store'], 'marcas' => ['/api/trademarks/store'],
            'personas' => ['/api/people/store'], 'usuarios' => ['/api/users/store'], 'colores' => ['/api/colors/store'],
            'bancos' => ['/api/banks/store'], 'productos' => ['/api/products/store'],
        ];
    }

    public function test_los_errores_404_y_405_estan_en_espanol_con_message_y_error(): void
    {
        $this->actingAsAdmin();
        foreach ([$this->getJson('/api/no-existe'), $this->getJson('/api/genders/find/999999999'), $this->getJson('/api/genders/store')] as $res) {
            $this->assertContains($res->getStatusCode(), [404, 405]);
            $this->assertIsString($res->json('message'));
            $this->assertIsString($res->json('error'));
            $this->assertDoesNotMatchRegularExpression('/\b(The|route|method|could not|No query results)\b/i', $res->json('message'));
        }
    }

    public function test_los_formularios_rechazan_html_y_caracteres_de_control(): void
    {
        $this->actingAsAdmin();
        $this->postJson('/api/genders/store', ['name' => '<b>X</b>', 'description' => 'ok'])->assertStatus(422)->assertJsonValidationErrors(['name']);
        $this->postJson('/api/genders/store', ['name' => "A\0B", 'description' => 'ok'])->assertStatus(422)->assertJsonValidationErrors(['name']);
    }
}
