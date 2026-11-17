<?php

namespace PruebasBackend\Feature;

use App\Http\Requests\Trademark\TrademarkStoreRequest;
use App\Models\BloodType;
use App\Models\DocumentType;
use App\Models\Gender;
use App\Models\Group;
use App\Models\Trademark;
use App\Services\FileService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use PruebasBackend\BackendTestCase;

/**
 * Observaciones del documento «BUGS POR CORREGIR» que se pueden comprobar en el backend.
 * Cada prueba describe el comportamiento CORRECTO; si falla, el bug existe.
 */
class BugsReportadosTest extends BackendTestCase
{
    private function personaValida(array $cambios = []): array
    {
        $documento = DocumentType::query()->where('name', 'like', '%CIUDADAN%')->first() ?? DocumentType::query()->firstOrFail();

        return array_merge([
            'document_type_id' => $documento->id,
            'document' => (string) random_int(1000000000, 1999999999),
            'names' => 'PRUEBA',
            'last_names' => 'AUTOMATICA',
            'gender_id' => Gender::query()->firstOrFail()->id,
            'birth_date' => '1990-01-01',
            'blood_type_id' => BloodType::query()->firstOrFail()->id,
            'address' => 'CALLE 1 # 2-3',
            'phone' => '3001234567',
        ], $cambios);
    }

    // ---------- Personas ----------

    public function test_una_cedula_de_ciudadania_acepta_de_6_a_13_digitos(): void
    {
        $tipo = DocumentType::query()->where('name', 'like', '%CIUDADAN%')->first();
        $this->assertNotNull($tipo, 'No hay un tipo de documento «Cédula de ciudadanía».');

        $reglas = collect($tipo->settings->validations ?? []);
        $rechazados = [];
        foreach ([6, 8, 10, 13] as $largo) {
            $documento = str_repeat('1', $largo);
            // Como PersonStoreRequest: el documento es válido si cumple alguna de las validaciones del tipo
            $cumple = $reglas->contains(fn ($r) => preg_match($r->regex, $documento) === 1);
            if (!$cumple) {
                $rechazados[] = "{$largo} dígitos";
            }
        }
        $this->assertSame([], $rechazados, 'Reglas guardadas para el tipo: ' . $reglas->pluck('regex')->implode(' | ') . '. Se rechazan: ' . implode(', ', $rechazados));
    }

    public function test_guardar_una_persona_valida_no_responde_error_500(): void
    {
        $this->actingAsAdmin();
        $res = $this->postJson('/api/people/store', $this->personaValida());
        $this->assertLessThan(500, $res->getStatusCode(), 'Respondió ' . $res->getStatusCode() . ': ' . substr($res->getContent(), 0, 250));
        $res->assertSuccessful();
    }

    public function test_editar_una_persona_valida_no_responde_error_500(): void
    {
        $this->actingAsAdmin();
        $creada = $this->postJson('/api/people/store', $this->personaValida());
        $id = $creada->json('data.person.id');
        $this->assertNotNull($id, 'No se pudo crear la persona de prueba: ' . substr($creada->getContent(), 0, 200));

        $res = $this->putJson("/api/people/update/{$id}", $this->personaValida(['names' => 'EDITADA']));
        $this->assertLessThan(500, $res->getStatusCode(), 'Respondió ' . $res->getStatusCode() . ': ' . substr($res->getContent(), 0, 250));
    }

    // ---------- Auditoría / Records ----------

    public function test_records_carga_con_los_parametros_que_envia_la_pantalla_sin_error_500(): void
    {
        $this->actingAsAdmin();
        $query = http_build_query([
            'search' => '', 'page' => '', 'column' => 'created_at', 'dir' => 'desc', 'event' => '',
            'start_date' => '', 'end_date' => '', 'user_id' => '', 'auditable_name' => '',
        ]);
        $res = $this->getJson('/api/audits/all?' . $query);
        $this->assertLessThan(500, $res->getStatusCode(), 'Respondió ' . $res->getStatusCode() . ': ' . substr($res->getContent(), 0, 250));

        $soloInicio = $this->getJson('/api/audits/all?' . http_build_query(['column' => 'created_at', 'dir' => 'desc', 'start_date' => '2026-01-01']));
        $this->assertLessThan(500, $soloInicio->getStatusCode(), 'Con solo fecha de inicio respondió ' . $soloInicio->getStatusCode());
    }

    // ---------- Tallas ----------

    public function test_una_talla_en_letras_xxs_se_puede_crear(): void
    {
        $this->actingAsAdmin();
        $res = $this->postJson('/api/sizes/store', ['name' => 'XXS', 'description' => 'TALLA XXS', 'settings' => ['code' => 'XXS', 'finished_product' => true]]);
        $this->assertTrue($res->isSuccessful(), 'XXS se rechazó (' . $res->getStatusCode() . '): ' . substr($res->getContent(), 0, 300));
    }

    public function test_la_talla_unica_u_se_puede_crear(): void
    {
        $this->actingAsAdmin();
        $res = $this->postJson('/api/sizes/store', ['name' => 'U', 'description' => 'TALLA U', 'settings' => ['code' => 'U', 'finished_product' => true]]);
        $this->assertTrue($res->isSuccessful(), 'U se rechazó (' . $res->getStatusCode() . '): ' . substr($res->getContent(), 0, 300));
    }

    public function test_el_codigo_de_una_talla_debe_ser_unico(): void
    {
        $this->actingAsAdmin();
        $res = $this->postJson('/api/sizes/store', ['name' => 'XL', 'description' => 'TALLA XL', 'settings' => ['code' => '04', 'finished_product' => true]]);
        $res->assertStatus(422);
        $this->assertArrayHasKey('settings.code', (array) $res->json('errors'), 'El código 04 ya existe y no se rechazó por código. Errores: ' . json_encode($res->json('errors')));
    }

    public function test_los_errores_de_validacion_de_tallas_estan_en_espanol(): void
    {
        $this->actingAsAdmin();
        $res = $this->postJson('/api/sizes/store', ['name' => '04', 'description' => 'T04', 'settings' => ['code' => 'abc', 'finished_product' => 'no-es-booleano']]);
        $res->assertStatus(422);
        $textos = collect($res->json('errors'))->flatten()->implode(' | ');
        $this->assertDoesNotMatchRegularExpression('/\b(The|must be|field|valid)\b/', $textos, "Mensajes en inglés: {$textos}");
    }

    // ---------- Marcas ----------

    public function test_las_validaciones_de_una_marca_con_id_repetido_se_rechazan_con_mensaje_en_espanol(): void
    {
        $this->actingAsAdmin();
        $marca = Trademark::query()->firstOrFail();
        $ahora = now()->toDateTimeString();
        $res = $this->putJson("/api/trademarks/setting/{$marca->id}", ['settings' => ['validations' => [
            ['id' => 1, 'regex' => '/^A/', 'message' => 'A', 'created_at' => $ahora],
            ['id' => 1, 'regex' => '/^B/', 'message' => 'B', 'created_at' => $ahora],
        ]]]);
        $res->assertStatus(422);
        $textos = collect($res->json('errors'))->flatten()->implode(' | ');
        $this->assertDoesNotMatchRegularExpression('/\b(The|field|duplicate value)\b/', $textos, "El mensaje de ids repetidos está en inglés: {$textos}");
    }

    public function test_el_formulario_de_marcas_acepta_imagenes_webp(): void
    {
        $reglas = (new TrademarkStoreRequest())->rules();
        $mimes = collect($reglas['logo.file'])->first(fn ($r) => is_string($r) && str_starts_with($r, 'mimes:'));
        $this->assertStringContainsString('webp', (string) $mimes, "Formatos permitidos para el logo: {$mimes}");
    }

    public function test_al_crear_una_marca_se_guarda_su_codigo(): void
    {
        Storage::fake('public');
        $this->actingAsAdmin();
        $res = $this->post('/api/trademarks/store', [
            'group_id' => Group::query()->firstOrFail()->id,
            'name' => 'ZZ MARCA DE PRUEBA',
            'description' => 'MARCA DE PRUEBA',
            'settings' => ['code' => 'ZT'],
            'logo' => ['file' => UploadedFile::fake()->image('logo.png', 120, 120), 'photo_type_id' => 2, 'photo_subtype_id' => 9],
        ], ['Accept' => 'application/json']);
        $this->assertTrue($res->isSuccessful(), 'No se pudo crear la marca de prueba (' . $res->getStatusCode() . '): ' . substr($res->getContent(), 0, 300));

        $marca = Trademark::query()->where('name', 'ZZ MARCA DE PRUEBA')->firstOrFail();
        $this->assertSame('ZT', $marca->settings->code ?? null, 'El código enviado al crear no quedó guardado.');
    }

    // ---------- Archivos e imágenes ----------

    public function test_la_extension_fileinfo_esta_disponible_para_subir_archivos(): void
    {
        $this->assertTrue(extension_loaded('fileinfo') && function_exists('mime_content_type'), 'Falta la extensión PHP fileinfo (mime_content_type).');
    }

    public function test_reemplazar_la_imagen_de_un_registro_actualiza_la_url_que_se_muestra(): void
    {
        Storage::fake('public');
        $marca = Trademark::query()->firstOrFail();
        $servicio = app(FileService::class);

        $servicio->save($marca, UploadedFile::fake()->image('logo-viejo.png', 100, 100), 2, 9, 'public');
        $nuevo = $servicio->save($marca, UploadedFile::fake()->image('logo-nuevo.png', 100, 100), 2, 9, 'public');

        $mostrado = $marca->fresh()->load('logo')->logo;
        $this->assertSame($nuevo->id, $mostrado?->id, 'Tras subir un logo nuevo, la marca sigue mostrando «' . ($mostrado->name ?? 'ninguno') . '» (se creó otro archivo, pero la relación devuelve el anterior).');
    }
}
