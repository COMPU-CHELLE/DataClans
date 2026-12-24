<?php

namespace Tests\Feature\Mythic;

use App\Models\MythicPlayer;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MythicRoleStateTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function statePayload(): array
    {
        return [
            'cfg' => ['y' => 2026, 'm' => 11, 'vk' => 1, 'pos' => [10, 7, 4, 2, ...array_fill(0, 21, 1)]],
            'R' => [['id' => 'r1', 'n' => 'Alpha'], ['id' => 'r2', 'n' => 'Beta']],
            'J' => [
                ['id' => 'p_jj', 'n' => 'JJ', 'g' => 'JJ-GAME', 'r' => 'r1', 'e' => 1],
                ['id' => 'p_mc', 'n' => 'McGREGOR', 'g' => '', 'r' => 'r1', 'e' => 1],
                ['id' => 'p_cotu', 'n' => 'COTUFITA', 'g' => '', 'r' => 'r2', 'e' => 1],
            ],
            'C' => [
                'r1' => ['2026-11-02' => [
                    'a' => ['p_cotu'],
                    's' => [
                        '7S1' => ['p' => 3, 'k' => ['p_jj' => 5, 'p_cotu' => 4]],
                        '7S2' => ['p' => 1, 'k' => ['p_mc' => 7]],
                    ],
                ]],
                'r2' => ['2026-11-03' => ['a' => [], 's' => ['8S1' => ['p' => 2, 'k' => ['p_cotu' => 9]]]]],
            ],
            'imp' => true,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function historyPayload(): array
    {
        $row = fn (string $player, string $roster, int $kills): array => [
            'y' => 2026, 'm' => 10, 'w' => 44, 'f' => '2026-10-26', 'r' => $roster, 'j' => $player, 'g' => '', 'o' => $roster,
            'k' => $kills, 'pa' => 3, 't' => 0, 'pts' => $kills + 4, 'ap' => 0,
        ];

        return [
            'R' => [[
                'y' => 2026, 'm' => 10, 'w' => 44, 'f' => '2026-10-26', 'r' => 'Alpha',
                'part' => 3, 'k' => 30, 'pk' => 30, 'pp' => 12, 'pts' => 42, 't' => [0, 0, 1, 2],
            ]],
            'P' => [$row('JJ', 'Alpha', 12), $row('McGREGOR', 'Alpha', 18)],
        ];
    }

    private function seedAsAdmin(): void
    {
        $this->actingAs(User::factory()->admin()->create());
        $this->putJson(route('mythic.api.state.update'), ['version' => null, 'state' => $this->statePayload()])->assertOk();
        $this->putJson(route('mythic.api.history.update'), ['version' => 1, 'history' => $this->historyPayload()])->assertOk();
    }

    public function test_a_player_only_receives_their_own_data()
    {
        $this->seedAsAdmin();
        $jj = User::factory()->player('p_jj')->create();

        $response = $this->actingAs($jj)->getJson(route('mythic.api.state.show'));

        $response->assertOk()
            ->assertJsonPath('me.playerId', 'p_jj')
            ->assertJsonPath('me.playerName', 'JJ')
            ->assertJsonCount(1, 'state.J')
            ->assertJsonPath('state.J.0.id', 'p_jj')
            ->assertJsonPath('state.C.r1.2026-11-02.s.7S1.k.p_jj', 5)
            ->assertJsonPath('state.C.r1.2026-11-02.s.7S1.p', 3)
            ->assertJsonPath('state.cfg.pos.0', 10)
            ->assertJsonCount(1, 'history.P')
            ->assertJsonPath('history.P.0.j', 'JJ')
            ->assertJsonPath('history.R', []);

        $body = (string) $response->getContent();

        foreach (['p_mc', 'p_cotu', 'McGREGOR', 'COTUFITA', '7S2', '2026-11-03'] as $leak) {
            $this->assertStringNotContainsString($leak, $body, "Se filtró {$leak} a un jugador.");
        }
    }

    public function test_a_support_player_sees_the_days_they_covered()
    {
        $this->seedAsAdmin();

        $response = $this->actingAs(User::factory()->player('p_cotu')->create())->getJson(route('mythic.api.state.show'));

        $response->assertOk()
            ->assertJsonPath('state.C.r1.2026-11-02.a', ['p_cotu'])
            ->assertJsonPath('state.C.r1.2026-11-02.s.7S1.k.p_cotu', 4)
            ->assertJsonPath('state.C.r2.2026-11-03.s.8S1.k.p_cotu', 9);

        $body = (string) $response->getContent();
        $this->assertStringNotContainsString('p_jj', $body);
        $this->assertStringNotContainsString('p_mc', $body);
        $this->assertStringNotContainsString('7S2', $body);
    }

    public function test_a_player_not_linked_to_anyone_gets_nothing()
    {
        $this->seedAsAdmin();

        $response = $this->actingAs(User::factory()->player()->create())->getJson(route('mythic.api.state.show'));

        $response->assertOk()
            ->assertJsonPath('me.playerId', null)
            ->assertJsonPath('state.J', [])
            ->assertJsonPath('history.P', []);
        $this->assertStringContainsString('"C":{}', (string) $response->getContent());
    }

    public function test_a_player_on_an_empty_database_gets_an_empty_state()
    {
        $this->actingAs(User::factory()->player()->create())
            ->getJson(route('mythic.api.state.show'))
            ->assertOk()
            ->assertJsonPath('empty', true);
    }

    public function test_managers_and_admins_receive_the_full_state()
    {
        $this->seedAsAdmin();

        foreach (['manager', 'admin'] as $role) {
            $this->actingAs(User::factory()->{$role}()->create())
                ->getJson(route('mythic.api.state.show'))
                ->assertOk()
                ->assertJsonCount(3, 'state.J')
                ->assertJsonCount(2, 'history.P')
                ->assertJsonPath('state.C.r1.2026-11-02.s.7S2.k.p_mc', 7);
        }
    }

    public function test_a_manager_can_edit_data_and_move_to_the_next_month()
    {
        $this->seedAsAdmin();
        $this->actingAs(User::factory()->manager()->create());

        $state = $this->statePayload();
        $state['J'][] = ['id' => 'p_new', 'n' => 'NUEVO', 'g' => '', 'r' => 'r1', 'e' => 1];
        $state['cfg']['m'] = 12;
        $state['C'] = [];

        $this->putJson(route('mythic.api.state.update'), ['version' => 2, 'state' => $state])
            ->assertOk()
            ->assertJsonPath('version', 3);

        $this->assertSame(4, MythicPlayer::query()->count());
    }

    public function test_a_manager_cannot_change_the_scoring_configuration()
    {
        $this->seedAsAdmin();
        $this->actingAs(User::factory()->manager()->create());

        $position = $this->statePayload();
        $position['cfg']['pos'][0] = 99;

        $killValue = $this->statePayload();
        $killValue['cfg']['vk'] = 2;

        $this->putJson(route('mythic.api.state.update'), ['version' => 2, 'state' => $position])->assertForbidden();
        $this->putJson(route('mythic.api.state.update'), ['version' => 2, 'state' => $killValue])->assertForbidden();

        // Un administrador sí puede.
        $this->actingAs(User::factory()->admin()->create());
        $this->putJson(route('mythic.api.state.update'), ['version' => 2, 'state' => $position])->assertOk();
    }

    public function test_a_manager_cannot_start_an_empty_database()
    {
        $this->actingAs(User::factory()->manager()->create());

        $this->putJson(route('mythic.api.state.update'), ['version' => null, 'state' => $this->statePayload()])
            ->assertForbidden()
            ->assertJsonPath('message', 'Un administrador debe iniciar la base de datos.');
    }
}
