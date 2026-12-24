<?php

namespace Tests\Feature\Mythic;

use App\Models\GameState;
use App\Models\Player;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PlayerDashboardStateTest extends TestCase
{
    use RefreshDatabase;

    private function seedGame(): void
    {
        $now = now();
        DB::table('rosters')->insert([
            ['id' => 'r1', 'name' => 'Alpha', 'sort_order' => 0, 'created_at' => $now, 'updated_at' => $now],
            ['id' => 'r2', 'name' => 'Beta', 'sort_order' => 1, 'created_at' => $now, 'updated_at' => $now],
        ]);
        foreach ([['j1', 'r1', 'Carlos', '111'], ['j2', 'r1', 'Ana', '222'], ['j3', 'r2', 'Luis', '333']] as $i => [$id, $roster, $name, $uid]) {
            DB::table('game_players')->insert([
                'id' => $id, 'uid' => $uid, 'roster_id' => $roster, 'name' => $name, 'game_name' => strtoupper($name),
                'aliases' => '[]', 'active' => 1, 'sort_order' => $i, 'created_at' => $now, 'updated_at' => $now,
            ]);
        }
        foreach ([['r1', 'j1', 'j2'], ['r2', 'j3', null]] as [$roster, $first, $second]) {
            $day = DB::table('game_days')->insertGetId(['roster_id' => $roster, 'played_on' => '2026-11-10', 'created_at' => $now, 'updated_at' => $now]);
            $capture = DB::table('game_captures')->insertGetId(['game_day_id' => $day, 'hour' => 7, 'room' => 1, 'placement' => $roster === 'r1' ? 1 : 2, 'created_at' => $now, 'updated_at' => $now]);
            DB::table('game_capture_players')->insert(['game_capture_id' => $capture, 'player_id' => $first, 'kills' => 8]);
            if ($second) {
                DB::table('game_capture_players')->insert(['game_capture_id' => $capture, 'player_id' => $second, 'kills' => 5]);
            }
        }
        DB::table('archived_roster_stats')->insert([
            'year' => 2026, 'month' => 10, 'week' => 42, 'played_on' => '2026-10-14', 'roster_name' => 'Beta', 'roster_id' => 'r2',
            'matches' => 6, 'kills' => 50, 'kill_points' => 50, 'placement_points' => 25, 'points' => 75,
            'top_counts' => '[1,2,0,0]', 'hour_points' => '[]', 'created_at' => $now, 'updated_at' => $now,
        ]);
        GameState::query()->create(['id' => 1, 'state' => [
            'cfg' => ['y' => 2026, 'm' => 11, 'vk' => 1, 'pos' => array_merge([10, 7, 4, 2], array_fill(0, 21, 1))],
            'ro' => 'r1', 'imp' => true,
        ]]);
    }

    public function test_a_player_gets_squad_totals_but_only_their_own_kills(): void
    {
        $this->seedGame();
        $user = User::factory()->create(['role' => 'player']);
        Player::query()->whereKey('j1')->update(['user_id' => $user->id]);

        $response = $this->actingAs($user)->getJson(route('game-state.show'))->assertOk();

        $response->assertJsonCount(1, 'state.J');
        $response->assertJsonPath('state.J.0.id', 'j1');
        $response->assertJsonPath('state.J.0.uid', '111');

        // Totales por squad del mes en curso: ambas squads, sin kills por jugador.
        $response->assertJsonCount(2, 'state.LR');
        $this->assertEqualsCanonicalizing(['Alpha', 'Beta'], array_column($response->json('state.LR'), 'r'));
        $this->assertSame(13, collect($response->json('state.LR'))->firstWhere('r', 'Alpha')['k']);

        // Las kills de otros jugadores no salen en las capturas del jugador.
        $captures = json_encode($response->json('state.C'));
        $this->assertStringContainsString('j1', $captures);
        $this->assertStringNotContainsString('j2', $captures);
        $this->assertStringNotContainsString('j3', $captures);

        // Histórico de squads (solo totales) disponible para el ranking.
        $response->assertJsonCount(1, 'history.R');
    }

    public function test_a_manager_still_gets_every_player_and_no_live_rows(): void
    {
        $this->seedGame();
        $manager = User::factory()->create(['role' => 'manager']);

        $response = $this->actingAs($manager)->getJson(route('game-state.show'))->assertOk();

        $response->assertJsonCount(3, 'state.J');
        $this->assertNull($response->json('state.LR'));
    }

    public function test_managers_save_uid_and_socials_from_the_players_window(): void
    {
        $this->seedGame();
        $manager = User::factory()->create(['role' => 'manager']);
        $state = $this->actingAs($manager)->getJson(route('game-state.show'))->json('state');
        $state['J'][0]['uid'] = '999888';
        $state['J'][0]['socials'] = ['instagram' => '@carlos', 'tiktok' => ''];

        $this->putJson(route('game-state.update'), ['state' => $state, 'history' => ['P' => [], 'R' => []]])->assertOk();

        $player = Player::query()->find('j1');
        $this->assertSame('999888', $player->uid);
        $this->assertSame(['instagram' => 'carlos'], $player->socials);
    }

    public function test_two_players_cannot_share_a_uid(): void
    {
        $this->seedGame();
        $manager = User::factory()->create(['role' => 'manager']);
        $state = $this->actingAs($manager)->getJson(route('game-state.show'))->json('state');
        $state['J'][0]['uid'] = '222';

        $this->putJson(route('game-state.update'), ['state' => $state, 'history' => ['P' => [], 'R' => []]])
            ->assertUnprocessable();
    }
}
