<?php

namespace PruebasBackend\Feature;

use App\Models\User;
use PruebasBackend\BackendTestCase;

/** Inicio y cierre de sesión: validación del formulario, mensajes de error y manejo del token. */
class AuthenticationTest extends BackendTestCase
{
    private function conToken(string $token): static
    {
        $this->app['auth']->forgetGuards();
        $this->flushHeaders();

        return $this->withHeaders(['Authorization' => 'Bearer ' . $token, 'Accept' => 'application/json']);
    }

    public function test_login_sin_datos_responde_422_con_errores_por_campo(): void
    {
        $this->postJson('/api/auth/login', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_login_con_correo_mal_formado_o_como_arreglo_responde_422(): void
    {
        $this->postJson('/api/auth/login', ['email' => 'no-es-correo', 'password' => 'x'])
            ->assertStatus(422)->assertJsonValidationErrors(['email']);
        $this->postJson('/api/auth/login', ['email' => ['a@b.co'], 'password' => 'x'])
            ->assertStatus(422)->assertJsonValidationErrors(['email']);
    }

    public function test_login_con_json_mal_formado_no_provoca_error_500(): void
    {
        $res = $this->call('POST', '/api/auth/login', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], '{"email": "a@b.co", "password": ');
        $this->assertLessThan(500, $res->getStatusCode());
    }

    public function test_login_no_revela_si_un_correo_existe(): void
    {
        $existente = User::query()->orderBy('id')->firstOrFail()->email;
        $conClaveMala = $this->postJson('/api/auth/login', ['email' => $existente, 'password' => 'incorrecta-123']);
        $inexistente = $this->postJson('/api/auth/login', ['email' => 'nadie-existe-xyz@kanri.test', 'password' => 'incorrecta-123']);

        $this->assertSame(
            $conClaveMala->getStatusCode(),
            $inexistente->getStatusCode(),
            "Un correo que existe responde {$conClaveMala->getStatusCode()} y uno que no existe {$inexistente->getStatusCode()}: permite averiguar qué correos están registrados."
        );
    }

    public function test_login_limita_los_intentos_fallidos_seguidos(): void
    {
        $correo = User::query()->orderBy('id')->firstOrFail()->email;
        $codigos = [];
        for ($i = 0; $i < 12; $i++) {
            $codigos[] = $this->postJson('/api/auth/login', ['email' => $correo, 'password' => 'mala-' . $i])->getStatusCode();
        }
        $this->assertContains(429, $codigos, 'Tras 12 intentos fallidos seguidos nunca se recibió 429. Códigos: ' . implode(' ', $codigos));
    }

    public function test_al_superar_5_intentos_fallidos_la_ip_se_bloquea_con_429_en_espanol(): void
    {
        $correo = User::query()->orderBy('id')->firstOrFail()->email;
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', ['email' => $correo, 'password' => 'mala-' . $i])->assertStatus(422);
        }
        $bloqueado = $this->postJson('/api/auth/login', ['email' => $correo, 'password' => 'mala-6']);
        $bloqueado->assertStatus(429)->assertHeader('Retry-After');
        $this->assertStringContainsString('bloquead', (string) $bloqueado->json('error.message'));
    }

    public function test_el_bloqueo_tambien_aplica_a_correos_que_no_existen(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', ['email' => 'nadie-existe-xyz@kanri.test', 'password' => 'x' . $i])->assertStatus(422);
        }
        $this->postJson('/api/auth/login', ['email' => 'nadie-existe-xyz@kanri.test', 'password' => 'x'])->assertStatus(429);
    }

    public function test_un_inicio_de_sesion_correcto_reinicia_el_contador_de_intentos(): void
    {
        $user = User::query()->orderBy('id')->firstOrFail();
        $user->forceFill(['password' => \Illuminate\Support\Facades\Hash::make('Clave-de-prueba-1!')])->save();

        for ($i = 0; $i < 4; $i++) {
            $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'mala'])->assertStatus(422);
        }
        $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'Clave-de-prueba-1!'])->assertOk();
        for ($i = 0; $i < 4; $i++) {
            $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'mala'])->assertStatus(422);
        }
    }

    public function test_el_cierre_de_sesion_invalida_solo_el_token_usado(): void
    {
        $user = User::query()->orderBy('id')->firstOrFail();
        $celular = $user->createToken('celular')->plainTextToken;
        $web = $user->createToken('web')->plainTextToken;

        $this->conToken($celular)->postJson('/api/auth/logout')->assertOk();
        $this->conToken($celular)->getJson('/api/auth/user')->assertStatus(401);
        $this->conToken($web)->getJson('/api/auth/user')->assertOk();
    }

    public function test_un_token_invalido_responde_401_con_mensaje(): void
    {
        $this->conToken('token-que-no-existe')->getJson('/api/auth/user')
            ->assertStatus(401)
            ->assertJsonStructure(['message']);
    }

    public function test_auth_user_entrega_usuario_y_menu(): void
    {
        $token = User::query()->orderBy('id')->firstOrFail()->createToken('t')->plainTextToken;
        $this->conToken($token)->getJson('/api/auth/user')
            ->assertOk()
            ->assertJsonStructure(['data' => ['user', 'navegation']]);
    }
}
