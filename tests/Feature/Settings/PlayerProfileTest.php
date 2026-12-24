<?php

namespace Tests\Feature\Settings;

use App\Models\Player;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PlayerProfileTest extends TestCase
{
    use RefreshDatabase;

    private function player(string $id = 'j1', array $attributes = []): array
    {
        $user = User::factory()->create(['role' => 'player']);
        $player = Player::query()->create($attributes + [
            'id' => $id, 'name' => $user->name, 'user_id' => $user->id, 'aliases' => [], 'active' => true, 'sort_order' => 0,
        ]);

        return [$user, $player];
    }

    public function test_the_profile_page_exposes_the_player_data(): void
    {
        [$user] = $this->player('j1', ['uid' => '123', 'game_name' => 'ZORRO', 'socials' => ['instagram' => 'zorro']]);

        $this->actingAs($user)->get(route('profile.edit'))->assertInertia(fn (Assert $page) => $page
            ->component('settings/profile')
            ->where('player.uid', '123')
            ->where('player.game_name', 'ZORRO')
            ->where('player.socials.instagram', 'zorro')
            ->has('player.networks', 7));
    }

    public function test_a_player_can_edit_uid_game_name_and_socials(): void
    {
        [$user, $player] = $this->player();

        $this->actingAs($user)->patch(route('profile.update'), [
            'name' => 'Carlos',
            'email' => 'carlos@example.com',
            'uid' => '6789012345',
            'game_name' => 'ZORRO',
            'socials' => ['instagram' => '@zorro', 'tiktok' => '', 'discord' => 'zorro#1', 'otra' => 'ignorada'],
        ])->assertSessionHasNoErrors();

        $player->refresh();
        $this->assertSame('6789012345', $player->uid);
        $this->assertSame('ZORRO', $player->game_name);
        $this->assertSame(['instagram' => 'zorro', 'discord' => 'zorro#1'], $player->socials);
    }

    public function test_the_uid_must_be_unique(): void
    {
        $this->player('j1', ['uid' => '555']);
        [$user] = $this->player('j2');

        $this->actingAs($user)->patch(route('profile.update'), ['name' => 'Otro', 'uid' => '555'])
            ->assertSessionHasErrors('uid');
    }

    public function test_keeping_your_own_uid_is_allowed(): void
    {
        [$user] = $this->player('j1', ['uid' => '555']);

        $this->actingAs($user)->patch(route('profile.update'), ['name' => 'Yo', 'uid' => '555', 'game_name' => 'YO'])
            ->assertSessionHasNoErrors();
    }

    public function test_accounts_without_a_player_do_not_get_the_player_section(): void
    {
        $user = User::factory()->create(['role' => 'admin']);

        $this->actingAs($user)->get(route('profile.edit'))->assertInertia(fn (Assert $page) => $page->where('player', null));
    }
}
