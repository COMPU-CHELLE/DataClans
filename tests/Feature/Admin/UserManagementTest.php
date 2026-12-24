<?php

namespace Tests\Feature\Admin;

use App\Enums\Role;
use App\Models\MythicPlayer;
use App\Models\MythicRoster;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class UserManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        MythicRoster::query()->create(['id' => 'r1', 'name' => 'Alpha', 'sort_order' => 0]);
        MythicPlayer::query()->create(['id' => 'p_jj', 'name' => 'JJ', 'roster_id' => 'r1', 'active' => true, 'sort_order' => 0]);
        MythicPlayer::query()->create(['id' => 'p_mc', 'name' => 'McGREGOR', 'roster_id' => 'r1', 'active' => true, 'sort_order' => 1]);

        $this->admin = User::factory()->admin()->create();
        $this->actingAs($this->admin);
    }

    public function test_the_page_lists_users_players_and_roles()
    {
        User::factory()->player('p_jj')->create(['name' => 'Jugador JJ']);

        $this->get(route('admin.users.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/users')
                ->has('users', 2)
                ->has('players', 2)
                ->where('players.0', ['id' => 'p_jj', 'name' => 'JJ', 'roster' => 'Alpha', 'linked' => true])
                ->where('players.1.linked', false)
                ->has('roles', 3)
                ->where('users.0.isSelf', fn (bool $self): bool => is_bool($self)));
    }

    public function test_an_admin_can_create_a_user_with_a_role_and_player()
    {
        $this->post(route('admin.users.store'), [
            'name' => 'Nuevo Jugador',
            'email' => 'nuevo@example.com',
            'password' => 'Str0ng-Passw0rd!',
            'role' => 'player',
            'player_id' => 'p_mc',
        ])->assertRedirect();

        $user = User::query()->where('email', 'nuevo@example.com')->firstOrFail();

        $this->assertSame(Role::Player, $user->role);
        $this->assertSame('p_mc', $user->player_id);
        $this->assertNotNull($user->email_verified_at);
    }

    public function test_user_creation_is_validated()
    {
        User::factory()->player('p_jj')->create(['email' => 'ya@example.com']);

        $valid = ['name' => 'X', 'email' => 'x@example.com', 'password' => 'Str0ng-Passw0rd!', 'role' => 'manager'];

        $this->post(route('admin.users.store'), ['email' => 'ya@example.com'] + $valid)->assertSessionHasErrors('email');
        $this->post(route('admin.users.store'), ['password' => '123'] + $valid)->assertSessionHasErrors('password');
        $this->post(route('admin.users.store'), ['role' => 'player'] + $valid)->assertSessionHasErrors('player_id');
        $this->post(route('admin.users.store'), ['role' => 'player', 'player_id' => 'p_jj'] + $valid)->assertSessionHasErrors('player_id');
        $this->post(route('admin.users.store'), ['role' => 'jefe'] + $valid)->assertSessionHasErrors('role');

        $this->assertDatabaseMissing('users', ['email' => 'x@example.com']);
    }

    public function test_an_admin_can_change_a_role_and_the_linked_player()
    {
        $user = User::factory()->manager()->create();

        $this->patch(route('admin.users.update', $user), ['role' => 'player', 'player_id' => 'p_mc'])->assertRedirect();

        $this->assertSame(Role::Player, $user->fresh()->role);
        $this->assertSame('p_mc', $user->fresh()->player_id);

        $this->patch(route('admin.users.update', $user), ['role' => 'manager', 'player_id' => ''])->assertRedirect();

        $this->assertSame(Role::Manager, $user->fresh()->role);
        $this->assertNull($user->fresh()->player_id);
    }

    public function test_a_player_cannot_be_linked_to_someone_already_taken_and_needs_a_link_as_player()
    {
        User::factory()->player('p_jj')->create();
        $user = User::factory()->manager()->create();

        $this->patch(route('admin.users.update', $user), ['role' => 'player', 'player_id' => 'p_jj'])->assertSessionHasErrors('player_id');
        $this->patch(route('admin.users.update', $user), ['role' => 'player'])->assertSessionHasErrors('player_id');
    }

    public function test_the_last_admin_cannot_be_demoted_or_deleted()
    {
        $this->patch(route('admin.users.update', $this->admin), ['role' => 'manager'])
            ->assertSessionHasErrors(['role' => 'Debe quedar al menos un administrador.']);
        $this->assertSame(Role::Admin, $this->admin->fresh()->role);

        // Con otro administrador sí se puede cambiar el rol del primero, pero nunca borrarse a sí mismo.
        $other = User::factory()->admin()->create();
        $this->patch(route('admin.users.update', $this->admin), ['role' => 'manager'])->assertSessionHasNoErrors();
        $this->assertSame(Role::Manager, $this->admin->fresh()->role);

        $this->actingAs($other);
        $this->delete(route('admin.users.destroy', $other))->assertSessionHasErrors('user');
        $this->assertModelExists($other);
    }

    public function test_an_admin_cannot_delete_themselves_but_can_delete_others()
    {
        $this->delete(route('admin.users.destroy', $this->admin))
            ->assertSessionHasErrors(['user' => 'No puedes eliminar tu propio usuario.']);
        $this->assertModelExists($this->admin);

        $other = User::factory()->player('p_jj')->create();
        $this->delete(route('admin.users.destroy', $other))->assertRedirect();
        $this->assertModelMissing($other);
    }

    public function test_deleting_a_player_unlinks_their_user_instead_of_failing()
    {
        $user = User::factory()->player('p_jj')->create();

        MythicPlayer::query()->whereKey('p_jj')->delete();

        $this->assertNull($user->fresh()->player_id);
    }
}
