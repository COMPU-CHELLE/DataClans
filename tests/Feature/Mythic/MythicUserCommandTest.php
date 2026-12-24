<?php

namespace Tests\Feature\Mythic;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MythicUserCommandTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_creates_a_user_with_access()
    {
        $this->artisan('mythic:user', [
            'email' => 'admin@example.com',
            '--name' => 'Admin',
            '--password' => 'Str0ng-Passw0rd!',
        ])->assertSuccessful();

        $user = User::query()->where('email', 'admin@example.com')->firstOrFail();

        $this->assertSame(Role::Admin, $user->role);
        $this->assertNotNull($user->email_verified_at);
        $this->assertNotSame('Str0ng-Passw0rd!', $user->password);
    }

    public function test_it_grants_and_revokes_access_for_an_existing_user()
    {
        $user = User::factory()->create();

        $this->artisan('mythic:user', ['email' => $user->email])->assertSuccessful();
        $this->assertSame(Role::Admin, $user->fresh()->role);

        $this->artisan('mythic:user', ['email' => $user->email, '--revoke' => true])->assertSuccessful();
        $this->assertNull($user->fresh()->role);
    }

    public function test_it_assigns_the_requested_role()
    {
        $this->artisan('mythic:user', [
            'email' => 'manager@example.com',
            '--name' => 'Manager',
            '--password' => 'Str0ng-Passw0rd!',
            '--role' => 'manager',
        ])->assertSuccessful();

        $this->assertSame(Role::Manager, User::query()->where('email', 'manager@example.com')->firstOrFail()->role);

        $this->artisan('mythic:user', ['email' => 'manager@example.com', '--role' => 'player'])->assertSuccessful();

        $this->assertSame(Role::Player, User::query()->where('email', 'manager@example.com')->firstOrFail()->role);
    }

    public function test_it_rejects_unknown_roles()
    {
        $this->artisan('mythic:user', ['email' => 'x@example.com', '--role' => 'jefe'])->assertFailed();
    }

    public function test_it_refuses_weak_passwords_for_new_users()
    {
        $this->artisan('mythic:user', [
            'email' => 'weak@example.com',
            '--name' => 'Weak',
            '--password' => '123',
        ])->assertFailed();

        $this->assertDatabaseMissing('users', ['email' => 'weak@example.com']);
    }

    public function test_revoking_an_unknown_user_fails()
    {
        $this->artisan('mythic:user', ['email' => 'nadie@example.com', '--revoke' => true])->assertFailed();
    }
}
