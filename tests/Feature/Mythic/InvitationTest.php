<?php

namespace Tests\Feature\Mythic;

use App\Enums\Role;
use App\Models\MythicInvitation;
use App\Models\MythicPlayer;
use App\Models\MythicRoster;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class InvitationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        MythicRoster::query()->create(['id' => 'r1', 'name' => 'Alpha', 'sort_order' => 0]);
        MythicPlayer::query()->create(['id' => 'p_jj', 'name' => 'JJ', 'roster_id' => 'r1', 'active' => true, 'sort_order' => 0]);
        MythicPlayer::query()->create(['id' => 'p_mc', 'name' => 'McGREGOR', 'roster_id' => 'r1', 'active' => true, 'sort_order' => 1]);
    }

    /**
     * Crea una invitación y devuelve el token en claro.
     *
     * @param  array<string, mixed>  $attributes
     */
    private function invitation(array $attributes = []): string
    {
        $token = 'token-de-prueba-'.bin2hex(random_bytes(8));

        MythicInvitation::query()->create($attributes + [
            'token_hash' => MythicInvitation::hashToken($token),
            'role' => Role::Player,
            'player_id' => 'p_jj',
            'expires_at' => now()->addDays(7),
        ]);

        return $token;
    }

    /**
     * @return array<string, string>
     */
    private function registration(string $email = 'jj@example.com'): array
    {
        return [
            'name' => 'JJ del clan',
            'email' => $email,
            'password' => 'Str0ng-Passw0rd!',
            'password_confirmation' => 'Str0ng-Passw0rd!',
        ];
    }

    public function test_an_admin_creates_a_one_time_link_and_only_the_hash_is_stored()
    {
        $this->actingAs(User::factory()->admin()->create());

        $response = $this->post(route('admin.invitations.store'), ['role' => 'player', 'player_id' => 'p_jj', 'days' => 7]);

        $response->assertRedirect(route('admin.users.index'))->assertSessionHas('invitation_url');

        $url = (string) session('invitation_url');
        $this->assertStringStartsWith(url('/invitations/'), $url);

        $token = basename($url);
        $invitation = MythicInvitation::query()->firstOrFail();

        $this->assertSame(MythicInvitation::hashToken($token), $invitation->token_hash);
        $this->assertDatabaseMissing('mythic_invitations', ['token_hash' => $token]);
        $this->assertSame(Role::Player, $invitation->role);
        $this->assertSame('p_jj', $invitation->player_id);
        $this->assertTrue($invitation->expires_at->between(now()->addDays(7)->subMinute(), now()->addDays(7)->addMinute()));
    }

    public function test_the_admin_page_shows_the_new_link_once()
    {
        $this->actingAs(User::factory()->admin()->create());

        $this->followingRedirects()
            ->post(route('admin.invitations.store'), ['role' => 'manager', 'days' => 1])
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/users')
                ->where('newInvitationUrl', fn (string $url): bool => str_contains($url, '/invitations/'))
                ->has('invitations', 1));

        $this->get(route('admin.users.index'))
            ->assertInertia(fn (Assert $page) => $page->where('newInvitationUrl', null));
    }

    public function test_invitation_data_is_validated()
    {
        $this->actingAs(User::factory()->admin()->create());
        User::factory()->player('p_mc')->create();

        $this->post(route('admin.invitations.store'), ['role' => 'player', 'days' => 7])->assertSessionHasErrors('player_id');
        $this->post(route('admin.invitations.store'), ['role' => 'player', 'player_id' => 'p_mc', 'days' => 7])->assertSessionHasErrors('player_id');
        $this->post(route('admin.invitations.store'), ['role' => 'player', 'player_id' => 'nadie', 'days' => 7])->assertSessionHasErrors('player_id');
        $this->post(route('admin.invitations.store'), ['role' => 'player', 'player_id' => 'p_jj', 'days' => 99])->assertSessionHasErrors('days');
        $this->post(route('admin.invitations.store'), ['role' => 'jefe', 'days' => 7])->assertSessionHasErrors('role');

        $this->post(route('admin.invitations.store'), ['role' => 'manager', 'days' => 3])->assertSessionHasNoErrors();
        $this->assertSame(1, MythicInvitation::query()->count());
    }

    public function test_a_valid_link_shows_the_registration_form()
    {
        $token = $this->invitation();

        $this->get(route('invitations.show', $token))
            ->assertInertia(fn (Assert $page) => $page
                ->component('auth/invitation')
                ->where('valid', true)
                ->where('roleLabel', 'Jugador')
                ->where('playerName', 'JJ')
                ->where('token', $token)
                ->has('passwordRules'));
    }

    public function test_links_that_do_not_work_explain_why()
    {
        $expired = $this->invitation(['expires_at' => now()->subMinute()]);
        $used = $this->invitation(['used_at' => now()]);
        $revoked = $this->invitation(['revoked_at' => now()]);

        foreach ([
            'no-existe' => 'Este enlace no existe.',
            $expired => 'Este enlace venció.',
            $used => 'Este enlace ya fue usado.',
            $revoked => 'Este enlace fue cancelado por un administrador.',
        ] as $token => $reason) {
            $this->get(route('invitations.show', (string) $token))
                ->assertInertia(fn (Assert $page) => $page
                    ->component('auth/invitation')
                    ->where('valid', false)
                    ->where('reason', $reason)
                    ->missing('token'));
        }
    }

    public function test_registering_creates_the_user_with_the_invited_role_and_player_and_burns_the_link()
    {
        $token = $this->invitation();

        $this->post(route('invitations.store', $token), $this->registration())->assertRedirect(route('dashboard'));

        $user = User::query()->where('email', 'jj@example.com')->firstOrFail();

        $this->assertAuthenticatedAs($user);
        $this->assertSame(Role::Player, $user->role);
        $this->assertSame('p_jj', $user->player_id);
        $this->assertNotNull($user->email_verified_at);
        $this->assertNotSame('Str0ng-Passw0rd!', $user->password);

        $invitation = MythicInvitation::query()->firstOrFail();
        $this->assertSame('used', $invitation->status());
        $this->assertSame($user->id, $invitation->used_by);

        // El mismo enlace ya no sirve.
        auth()->logout();
        $this->get(route('invitations.show', $token))->assertInertia(fn (Assert $page) => $page->where('valid', false));
        $this->post(route('invitations.store', $token), $this->registration('otro@example.com'))->assertSessionHasErrors('email');
        $this->assertDatabaseMissing('users', ['email' => 'otro@example.com']);
    }

    public function test_a_manager_invitation_needs_no_player()
    {
        $token = $this->invitation(['role' => Role::Manager, 'player_id' => null]);

        $this->post(route('invitations.store', $token), $this->registration('manager@example.com'))->assertRedirect(route('dashboard'));

        $user = User::query()->where('email', 'manager@example.com')->firstOrFail();
        $this->assertSame(Role::Manager, $user->role);
        $this->assertNull($user->player_id);
    }

    public function test_expired_revoked_and_unknown_links_cannot_register()
    {
        $expired = $this->invitation(['expires_at' => now()->subMinute()]);
        $revoked = $this->invitation(['revoked_at' => now(), 'player_id' => 'p_mc']);

        foreach ([$expired, $revoked, 'no-existe'] as $token) {
            $this->post(route('invitations.store', $token), $this->registration())->assertSessionHasErrors('email');
        }

        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['email' => 'jj@example.com']);
    }

    public function test_it_refuses_a_player_that_already_has_a_user()
    {
        $token = $this->invitation();
        User::factory()->player('p_jj')->create();

        $this->post(route('invitations.store', $token), $this->registration())->assertSessionHasErrors('email');

        $this->assertDatabaseMissing('users', ['email' => 'jj@example.com']);
        $this->assertSame('pending', MythicInvitation::query()->firstOrFail()->status());
    }

    public function test_registration_data_is_validated()
    {
        $token = $this->invitation();
        User::factory()->create(['email' => 'jj@example.com']);

        $this->post(route('invitations.store', $token), $this->registration())->assertSessionHasErrors('email');
        $this->post(route('invitations.store', $token), ['password_confirmation' => 'x'] + $this->registration('nuevo@example.com'))->assertSessionHasErrors('password');
        $this->post(route('invitations.store', $token), ['password' => '123', 'password_confirmation' => '123'] + $this->registration('nuevo@example.com'))->assertSessionHasErrors('password');

        $this->assertSame('pending', MythicInvitation::query()->firstOrFail()->status());
    }

    public function test_signed_in_users_are_sent_away_from_invitation_links()
    {
        $token = $this->invitation();
        $this->actingAs(User::factory()->admin()->create());

        $this->get(route('invitations.show', $token))->assertRedirect();
    }

    public function test_an_admin_can_cancel_a_pending_invitation()
    {
        $token = $this->invitation();
        $this->actingAs(User::factory()->admin()->create());

        $this->delete(route('admin.invitations.destroy', MythicInvitation::query()->firstOrFail()))->assertRedirect();

        $this->assertSame('revoked', MythicInvitation::query()->firstOrFail()->status());

        auth()->logout();
        $this->get(route('invitations.show', $token))->assertInertia(fn (Assert $page) => $page->where('valid', false));
    }
}
