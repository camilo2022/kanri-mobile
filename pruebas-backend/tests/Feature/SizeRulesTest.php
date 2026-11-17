<?php

namespace PruebasBackend\Feature;

use App\Models\Size;
use PruebasBackend\BackendTestCase;

/**
 * Reglas de las tallas: el código (único, sin espacios, en mayúsculas) es la identidad; nombre y descripción se muestran
 * en el listado. Formato: nombre T04, descripción Talla 04 y código 04; las tallas en letras (XXS a XXL) y la talla
 * única (U) usan la letra como nombre y como código (descripción «Talla XXS»).
 */
class SizeRulesTest extends BackendTestCase
{
    private function talla(array $cambios = []): array
    {
        return array_replace_recursive([
            'name' => 'XXS',
            'description' => 'TALLA XXS',
            'settings' => ['code' => 'XXS', 'finished_product' => true],
        ], $cambios);
    }

    /** @dataProvider tallasValidas */
    public function test_se_aceptan_las_tallas_en_letras_y_la_unica(string $nombre): void
    {
        $this->actingAsAdmin();
        if (Size::withTrashed()->where('name', $nombre)->exists()) {
            $this->markTestSkipped("Ya existe la talla {$nombre} en la base de datos.");
        }
        $res = $this->postJson('/api/sizes/store', $this->talla(['name' => $nombre, 'description' => "Talla {$nombre}", 'settings' => ['code' => $nombre]]));
        $this->assertTrue($res->isSuccessful(), "{$nombre} se rechazó: " . substr($res->getContent(), 0, 300));
    }

    public function test_se_acepta_el_formato_nombre_t04_descripcion_talla_04_y_codigo_04(): void
    {
        $this->actingAsAdmin();
        if (Size::withTrashed()->where('name', 'T98')->exists()) {
            $this->markTestSkipped('Ya existe la talla T98.');
        }
        $res = $this->postJson('/api/sizes/store', ['name' => 't98', 'description' => 'talla   98', 'settings' => ['code' => '98', 'finished_product' => true]]);
        $res->assertSuccessful();

        $talla = Size::query()->where('name', 'T98')->firstOrFail();
        $this->assertSame('TALLA 98', $talla->description, 'La descripción debe guardarse normalizada: mayúsculas y un solo espacio.');
        $this->assertSame('98', $talla->settings->code);
    }

    /** @dataProvider descripcionesInvalidas */
    public function test_se_rechazan_descripciones_que_no_son_talla_y_el_codigo(string $descripcion): void
    {
        $this->actingAsAdmin();
        $this->postJson('/api/sizes/store', $this->talla(['description' => $descripcion]))
            ->assertStatus(422)->assertJsonValidationErrors(['description']);
    }

    public static function descripcionesInvalidas(): array
    {
        return ['formato anterior T04' => ['T04'], 'sin código' => ['TALLA'], 'número impar' => ['TALLA 05'], 'otra cosa' => ['PANTALON']];
    }

    public static function tallasValidas(): array
    {
        return ['XXS' => ['XXS'], 'XXL' => ['XXL'], 'U' => ['U']];
    }

    /** @dataProvider nombresInvalidos */
    public function test_se_rechazan_nombres_que_no_son_tallas(string $nombre): void
    {
        $this->actingAsAdmin();
        $this->postJson('/api/sizes/store', $this->talla(['name' => $nombre, 'settings' => ['code' => 'ZZ1']]))
            ->assertStatus(422)->assertJsonValidationErrors(['name']);
    }

    public static function nombresInvalidos(): array
    {
        return ['sin la T' => ['04'], 'T con número impar' => ['T05'], 'una letra rara' => ['Z'], 'con espacios' => ['X L'], 'muy largo' => ['XXXL'], 'T con letras' => ['TXXS']];
    }

    public function test_el_codigo_no_admite_espacios_ni_simbolos(): void
    {
        $this->actingAsAdmin();
        foreach (['X S', 'AB-1', 'ABCDEF', 'á1'] as $codigo) {
            $res = $this->postJson('/api/sizes/store', $this->talla(['name' => 'XXS', 'settings' => ['code' => $codigo]]));
            $res->assertStatus(422);
            $this->assertArrayHasKey('settings.code', (array) $res->json('errors'), "El código «{$codigo}» no se rechazó.");
        }
    }

    public function test_el_codigo_se_guarda_en_mayusculas_y_sin_espacios_en_los_extremos(): void
    {
        $this->actingAsAdmin();
        if (Size::withTrashed()->where('name', 'XXS')->exists()) {
            $this->markTestSkipped('Ya existe la talla XXS.');
        }
        $res = $this->postJson('/api/sizes/store', $this->talla(['settings' => ['code' => '  xxs ']]));
        $res->assertSuccessful();
        $this->assertSame('XXS', Size::query()->where('name', 'XXS')->firstOrFail()->settings->code);
    }

    public function test_el_codigo_debe_ser_unico(): void
    {
        $existente = Size::query()->get()->first(fn ($s) => filled($s->settings->code ?? null));
        $this->assertNotNull($existente, 'No hay tallas con código para probar la unicidad.');

        $this->actingAsAdmin();
        $res = $this->postJson('/api/sizes/store', $this->talla(['name' => 'XXL', 'settings' => ['code' => $existente->settings->code]]));
        $res->assertStatus(422);
        $this->assertArrayHasKey('settings.code', (array) $res->json('errors'));
    }

    public function test_editar_una_talla_sin_cambiar_su_codigo_no_lo_marca_como_repetido(): void
    {
        $talla = Size::query()->get()->first(fn ($s) => ($s->settings->finished_product ?? false) && filled($s->settings->code ?? null));
        $this->assertNotNull($talla, 'No hay una talla de producto terminado con código para editar.');

        $this->actingAsAdmin();
        $this->putJson("/api/sizes/update/{$talla->id}", [
            'name' => $talla->name,
            'description' => $talla->description,
            'settings' => ['code' => $talla->settings->code, 'finished_product' => true],
        ])->assertOk();
    }

    public function test_editar_una_talla_con_el_codigo_de_otra_se_rechaza(): void
    {
        $tallas = Size::query()->get()->filter(fn ($s) => filled($s->settings->code ?? null))->values();
        $this->assertGreaterThanOrEqual(2, $tallas->count(), 'Se necesitan al menos dos tallas con código.');
        [$a, $b] = [$tallas[0], $tallas[1]];

        $this->actingAsAdmin();
        $res = $this->putJson("/api/sizes/update/{$a->id}", [
            'name' => $a->name,
            'description' => $a->description,
            'settings' => ['code' => $b->settings->code, 'finished_product' => (bool) ($a->settings->finished_product ?? false)],
        ]);
        $res->assertStatus(422);
        $this->assertArrayHasKey('settings.code', (array) $res->json('errors'));
    }

    public function test_editar_una_talla_exige_el_codigo_para_no_perderlo(): void
    {
        $talla = Size::query()->firstOrFail();
        $this->actingAsAdmin();
        $res = $this->putJson("/api/sizes/update/{$talla->id}", [
            'name' => $talla->name,
            'description' => $talla->description,
            'settings' => ['finished_product' => (bool) ($talla->settings->finished_product ?? false)],
        ]);
        $res->assertStatus(422);
        $this->assertArrayHasKey('settings.code', (array) $res->json('errors'));
    }

    public function test_los_errores_de_validacion_estan_en_espanol(): void
    {
        $this->actingAsAdmin();
        $res = $this->postJson('/api/sizes/store', ['name' => '04', 'description' => ['x'], 'settings' => ['code' => ['x'], 'finished_product' => 'no']]);
        $res->assertStatus(422);
        $textos = collect($res->json('errors'))->flatten()->implode(' | ');
        $this->assertDoesNotMatchRegularExpression('/\b(The|must be|field|valid)\b/', $textos, "Mensajes en inglés: {$textos}");
    }
}
