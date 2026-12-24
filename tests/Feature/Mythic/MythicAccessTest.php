<?php

namespace Tests\Feature\Mythic;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MythicAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_home_page_redirects_to_the_dashboard()
    {
        $this->get(route('home'))->assertRedirect('/dashboard');
    }

    public function test_guests_cannot_reach_anything()
    {
        $this->get(route('dashboard'))->assertRedirect(route('login'));
        $this->get(route('mythic.app'))->assertRedirect(route('login'));
        $this->get(route('admin.users.index'))->assertRedirect(route('login'));
        $this->getJson(route('mythic.api.state.show'))->assertUnauthorized();
        $this->getJson(route('mythic.api.seed'))->assertUnauthorized();
        $this->putJson(route('mythic.api.state.update'), [])->assertUnauthorized();
        $this->putJson(route('mythic.api.history.update'), [])->assertUnauthorized();
        $this->postJson(route('mythic.api.captures.read'), [])->assertUnauthorized();
    }

    public function test_users_without_a_role_are_forbidden_everywhere()
    {
        $this->actingAs(User::factory()->create());

        $this->get(route('dashboard'))->assertForbidden();
        $this->get(route('mythic.app'))->assertForbidden();
        $this->get(route('admin.users.index'))->assertForbidden();
        $this->getJson(route('mythic.api.state.show'))->assertForbidden();
        $this->getJson(route('mythic.api.seed'))->assertForbidden();
        $this->putJson(route('mythic.api.state.update'), [])->assertForbidden();
        $this->putJson(route('mythic.api.history.update'), [])->assertForbidden();
        $this->postJson(route('mythic.api.captures.read'), [])->assertForbidden();
    }

    public function test_any_role_can_open_the_dashboard_the_app_and_read_the_state()
    {
        foreach (['admin', 'manager', 'player'] as $role) {
            $this->actingAs(User::factory()->{$role}()->create());

            $this->get(route('dashboard'))->assertOk();
            $this->get(route('mythic.app'))->assertOk();
            $this->getJson(route('mythic.api.state.show'))->assertOk()->assertJsonPath('me.role', $role);
        }
    }

    public function test_players_cannot_write_or_read_captures_or_administer()
    {
        $this->actingAs(User::factory()->player()->create());

        $this->putJson(route('mythic.api.state.update'), [])->assertForbidden();
        $this->putJson(route('mythic.api.history.update'), [])->assertForbidden();
        $this->postJson(route('mythic.api.captures.read'), [])->assertForbidden();
        $this->getJson(route('mythic.api.seed'))->assertForbidden();
        $this->get(route('admin.users.index'))->assertForbidden();
    }

    public function test_managers_can_write_but_not_administer()
    {
        $this->actingAs(User::factory()->manager()->create());

        // Pasan el control de rol; el cuerpo vacío falla después, en la validación.
        $this->putJson(route('mythic.api.state.update'), [])->assertUnprocessable();
        $this->putJson(route('mythic.api.history.update'), [])->assertUnprocessable();
        $this->postJson(route('mythic.api.captures.read'), [])->assertUnprocessable();

        $this->getJson(route('mythic.api.seed'))->assertForbidden();
        $this->get(route('admin.users.index'))->assertForbidden();
        $this->post(route('admin.users.store'), [])->assertForbidden();
        $this->post(route('admin.invitations.store'), [])->assertForbidden();
    }

    public function test_admins_can_reach_the_seed_and_the_user_administration()
    {
        $this->actingAs(User::factory()->admin()->create());

        $seed = $this->get(route('mythic.api.seed'));
        $seed->assertOk();

        $data = json_decode($seed->streamedContent(), true);
        $this->assertArrayHasKey('SEED', $data);
        $this->assertCount(150, $data['IMP']);

        $this->get(route('admin.users.index'))->assertOk();
    }

    public function test_the_app_page_carries_no_clan_data()
    {
        $html = (string) file_get_contents(resource_path('mythic/app.html'));

        foreach (['COTUFITA', 'McGREGOR', 'NARY', 'AREX', 'window.claude'] as $secret) {
            $this->assertStringNotContainsString($secret, $html);
        }

        $this->assertFileDoesNotExist(public_path('app/index.html'));
    }
}
