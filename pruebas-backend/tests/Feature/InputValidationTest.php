<?php

namespace PruebasBackend\Feature;

use PruebasBackend\BackendTestCase;

/** Validación de formularios: qué datos se aceptan, cuáles se rechazan y cómo se informa. */
class InputValidationTest extends BackendTestCase
{
    public function test_un_formulario_vacio_se_rechaza_con_422_y_errores_por_campo(): void
    {
        $this->actingAsAdmin();
        $this->postJson('/api/genders/store', [])->assertStatus(422)->assertJsonValidationErrors(['name', 'description']);
    }

    public function test_un_nombre_demasiado_largo_se_rechaza(): void
    {
        $this->actingAsAdmin();
        $this->postJson('/api/genders/store', ['name' => str_repeat('A', 80), 'description' => 'ok'])
            ->assertStatus(422)->assertJsonValidationErrors(['name']);
    }

    public function test_un_campo_de_texto_enviado_como_arreglo_se_rechaza(): void
    {
        $this->actingAsAdmin();
        $this->postJson('/api/genders/store', ['name' => ['A'], 'description' => 'ok'])
            ->assertStatus(422)->assertJsonValidationErrors(['name']);
    }

    public function test_un_registro_duplicado_se_rechaza_con_422(): void
    {
        $this->actingAsAdmin();
        $datos = ['name' => 'ZZPRUEBADUP', 'description' => 'GENERO DE PRUEBA'];
        $this->postJson('/api/genders/store', $datos)->assertSuccessful();
        $this->postJson('/api/genders/store', $datos)->assertStatus(422)->assertJsonValidationErrors(['name']);
    }

    public function test_los_roles_se_rechazan_si_el_nombre_no_cumple_el_formato(): void
    {
        $this->actingAsAdmin();
        $this->postJson('/api/authorization/roles/store', ['name' => 'Rol Con Espacios', 'title' => 'x', 'description' => 'x'])
            ->assertStatus(422)->assertJsonValidationErrors(['name']);
    }

    public function test_crear_dos_veces_seguidas_el_mismo_rol_responde_422_con_el_error_del_campo(): void
    {
        $this->actingAsAdmin();
        $datos = ['name' => 'rol_de_prueba_doble', 'title' => 'Rol de prueba', 'description' => 'Rol de prueba'];
        $this->postJson('/api/authorization/roles/store', $datos)->assertSuccessful();
        $this->postJson('/api/authorization/roles/store', $datos)
            ->assertStatus(422)
            ->assertJsonStructure(['message', 'errors' => ['name']]);
    }

    public function test_crear_dos_veces_seguidas_el_mismo_permiso_responde_422_y_no_error_500(): void
    {
        $this->actingAsAdmin();
        $rol = \App\Models\Role::query()->firstOrFail();
        $datos = ['name' => 'prueba.doble', 'title' => 'Permiso de prueba', 'description' => 'Permiso de prueba', 'role_id' => $rol->id];
        $this->postJson('/api/authorization/permissions/store', $datos)->assertSuccessful();
        $segundo = $this->postJson('/api/authorization/permissions/store', $datos);
        $this->assertSame(422, $segundo->getStatusCode(), 'El segundo envío devolvió ' . $segundo->getStatusCode() . ': ' . substr($segundo->getContent(), 0, 200));
    }

    public function test_el_texto_con_html_o_script_se_rechaza(): void
    {
        $this->actingAsAdmin();
        $res = $this->postJson('/api/genders/store', ['name' => '<SCRIPT>ALERT(1)</SCRIPT>', 'description' => 'ok']);
        $this->assertSame(422, $res->getStatusCode(), 'El nombre con <SCRIPT> se aceptó (código ' . $res->getStatusCode() . ').');
    }

    public function test_el_texto_con_bytes_nulos_se_rechaza(): void
    {
        $this->actingAsAdmin();
        $res = $this->postJson('/api/genders/store', ['name' => "ZZ\0NULO", 'description' => 'ok']);
        $this->assertSame(422, $res->getStatusCode(), 'El nombre con un byte nulo se aceptó (código ' . $res->getStatusCode() . ').');
    }

    public function test_los_listados_con_busqueda_tipo_inyeccion_sql_responden_200(): void
    {
        $this->actingAsAdmin();
        $this->getJson('/api/genders/all?search=' . urlencode("' OR 1=1 --") . '&with_trashed=true')->assertOk();
    }

    public function test_per_page_negativo_se_rechaza_con_422(): void
    {
        $this->actingAsAdmin();
        $res = $this->getJson('/api/genders/all?per_page=-5&with_trashed=true');
        $this->assertSame(422, $res->getStatusCode(), 'per_page=-5 respondió ' . $res->getStatusCode());
    }

    public function test_la_columna_de_orden_solo_acepta_las_permitidas(): void
    {
        $this->actingAsAdmin();
        $this->getJson('/api/genders/all?column=password;DROP&dir=asc&with_trashed=true')
            ->assertStatus(422)->assertJsonValidationErrors(['column']);
    }
}
