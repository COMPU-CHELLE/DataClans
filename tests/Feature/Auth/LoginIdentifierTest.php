<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LoginIdentifierTest extends TestCase
{
    use RefreshDatabase;

    private function login(string $identifier, string $password = 'password')
    {
        return $this->post(route('login.store'), ['username' => $identifier, 'password' => $password]);
    }

    public function test_user_can_log_in_with_username_email_or_name(): void
    {
        $user = User::factory()->create(['name' => 'Carlos Pérez', 'username' => 'carlosp', 'email' => 'carlos@example.com']);

        foreach (['carlosp', 'CarlosP', 'carlos@example.com', 'Carlos@Example.com', 'carlos pérez'] as $identifier) {
            $this->login($identifier);
            $this->assertAuthenticatedAs($user);
            $this->post(route('logout'));
            $this->assertGuest();
        }
    }

    public function test_wrong_password_is_rejected_for_every_identifier(): void
    {
        User::factory()->create(['name' => 'Ana', 'username' => 'ana1', 'email' => 'ana@example.com']);

        foreach (['ana1', 'ana@example.com', 'Ana'] as $identifier) {
            $this->login($identifier, 'incorrecta');
            $this->assertGuest();
        }
    }

    public function test_a_repeated_name_only_logs_in_when_the_password_identifies_one_account(): void
    {
        $first = User::factory()->create(['name' => 'Luis', 'username' => 'luis1', 'password' => 'clave-uno']);
        User::factory()->create(['name' => 'Luis', 'username' => 'luis2', 'password' => 'clave-dos']);
        User::factory()->create(['name' => 'Pedro', 'username' => 'pedro1', 'password' => 'misma']);
        User::factory()->create(['name' => 'Pedro', 'username' => 'pedro2', 'password' => 'misma']);

        $this->login('Luis', 'clave-uno');
        $this->assertAuthenticatedAs($first);
        $this->post(route('logout'));

        $this->login('Pedro', 'misma');
        $this->assertGuest();
    }

    public function test_inactive_accounts_cannot_log_in_by_name(): void
    {
        User::factory()->create(['name' => 'Inactivo', 'username' => 'inact', 'is_active' => false]);

        $this->login('Inactivo');
        $this->assertGuest();
    }
}
