<?php

namespace Tests\Feature\Mythic;

use App\Models\MythicCapture;
use App\Models\MythicCaptureKill;
use App\Models\MythicHistoryPlayerDay;
use App\Models\MythicPlayer;
use App\Models\MythicRoster;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MythicStateTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->actingAs(User::factory()->admin()->create());
    }

    /**
     * @return array<string, mixed>
     */
    private function statePayload(): array
    {
        return [
            'cfg' => ['y' => 2026, 'm' => 11, 'vk' => 1, 'pos' => [10, 7, 4, 2, ...array_fill(0, 21, 1)]],
            'R' => [['id' => 'r1', 'n' => 'Alpha'], ['id' => 'r2', 'n' => 'Beta']],
            'J' => [
                ['id' => 'j1', 'n' => 'JJ', 'g' => '', 'r' => 'r1', 'e' => 1],
                ['id' => 'j2', 'n' => 'McGREGOR', 'g' => 'CODFAB', 'r' => 'r1', 'e' => 1],
                ['id' => 'j3', 'n' => 'COTUFITA', 'g' => '', 'r' => 'r2', 'e' => 1],
                ['id' => 'j4', 'n' => 'SIN SQUAD', 'g' => '', 'r' => '', 'e' => 0],
            ],
            'C' => [
                'r1' => [
                    '2026-11-02' => [
                        'a' => ['j3'],
                        's' => [
                            '7S1' => ['p' => 3, 'k' => ['j1' => 5, 'j3' => 4]],
                            '7S2' => ['k' => ['j2' => 0]],
                        ],
                    ],
                ],
            ],
            'imp' => true,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function historyPayload(): array
    {
        return [
            'R' => [[
                'y' => 2026, 'm' => 10, 'w' => 44, 'f' => '2026-10-26', 'r' => 'Alpha',
                'part' => 5, 'k' => 40, 'pk' => 40, 'pp' => 20, 'pts' => 60, 't' => [1, 0, 0, 4], 'h' => [10, 20, 15, 15],
            ], [
                'y' => 2026, 'm' => 9, 'w' => 40, 'f' => '2026-09-28', 'r' => 'Beta',
                'part' => 2, 'k' => 10, 'pk' => 10, 'pp' => 2, 'pts' => 12.5, 't' => [0, 0, 0, 2],
            ]],
            'P' => [[
                'y' => 2026, 'm' => 10, 'w' => 44, 'f' => '2026-10-26', 'r' => 'Alpha', 'j' => 'JJ', 'g' => '', 'o' => 'Alpha',
                'k' => 20, 'pa' => 5, 't' => 1, 'pts' => 30, 'ap' => 0,
            ], [
                'y' => 2026, 'm' => 10, 'w' => 44, 'f' => '2026-10-26', 'r' => 'Alpha', 'j' => 'COTUFITA', 'g' => 'Cotu', 'o' => 'Beta',
                'k' => 8, 'pa' => 2, 't' => 0, 'pts' => 9, 'ap' => 1,
            ]],
        ];
    }

    public function test_an_empty_database_reports_that_it_is_empty()
    {
        $response = $this->getJson(route('mythic.api.state.show'));

        $response->assertOk()
            ->assertJsonPath('empty', true)
            ->assertJsonPath('version', 0)
            ->assertJsonPath('state', null)
            ->assertJsonPath('history.P', [])
            ->assertJsonPath('history.R', []);
    }

    public function test_the_state_is_saved_in_tables_and_loaded_back_with_the_same_shape()
    {
        $this->putJson(route('mythic.api.state.update'), ['version' => null, 'state' => $this->statePayload()])
            ->assertOk()
            ->assertJsonPath('version', 1);

        $this->assertSame(2, MythicRoster::query()->count());
        $this->assertSame(4, MythicPlayer::query()->count());
        $this->assertSame(2, MythicCapture::query()->count());
        $this->assertSame(3, MythicCaptureKill::query()->count());

        $response = $this->getJson(route('mythic.api.state.show'));

        $response->assertOk()
            ->assertJsonPath('empty', false)
            ->assertJsonPath('version', 1)
            ->assertJsonPath('state.cfg.y', 2026)
            ->assertJsonPath('state.cfg.m', 11)
            ->assertJsonPath('state.cfg.pos.0', 10)
            ->assertJsonPath('state.cfg.pos.24', 1)
            ->assertJsonPath('state.imp', true)
            ->assertJsonPath('state.R.0', ['id' => 'r1', 'n' => 'Alpha'])
            ->assertJsonPath('state.J.1', ['id' => 'j2', 'n' => 'McGREGOR', 'g' => 'CODFAB', 'r' => 'r1', 'e' => 1])
            ->assertJsonPath('state.J.3.r', '')
            ->assertJsonPath('state.J.3.e', 0)
            ->assertJsonPath('state.C.r1.2026-11-02.a', ['j3'])
            ->assertJsonPath('state.C.r1.2026-11-02.s.7S1.p', 3)
            ->assertJsonPath('state.C.r1.2026-11-02.s.7S1.k.j1', 5)
            ->assertJsonPath('state.C.r1.2026-11-02.s.7S1.k.j3', 4)
            ->assertJsonPath('state.C.r1.2026-11-02.s.7S2.k.j2', 0);
    }

    public function test_the_capture_is_always_encoded_as_an_object()
    {
        $payload = $this->statePayload();
        $payload['C'] = [];

        $this->putJson(route('mythic.api.state.update'), ['version' => null, 'state' => $payload])->assertOk();

        $this->assertStringContainsString('"C":{}', (string) $this->getJson(route('mythic.api.state.show'))->getContent());
    }

    public function test_saving_with_a_stale_version_is_rejected()
    {
        $this->putJson(route('mythic.api.state.update'), ['version' => null, 'state' => $this->statePayload()])->assertOk();

        $this->putJson(route('mythic.api.state.update'), ['version' => null, 'state' => $this->statePayload()])->assertStatus(409);
        $this->putJson(route('mythic.api.state.update'), ['version' => 0, 'state' => $this->statePayload()])->assertStatus(409);

        $this->putJson(route('mythic.api.state.update'), ['version' => 1, 'state' => $this->statePayload()])
            ->assertOk()
            ->assertJsonPath('version', 2);
    }

    public function test_a_removed_roster_takes_its_captures_with_it_and_its_name_can_be_reused()
    {
        $this->putJson(route('mythic.api.state.update'), ['version' => null, 'state' => $this->statePayload()])->assertOk();

        $payload = $this->statePayload();
        $payload['R'] = [['id' => 'r2', 'n' => 'Beta'], ['id' => 'r9', 'n' => 'Alpha']];
        $payload['J'] = [['id' => 'j3', 'n' => 'COTUFITA', 'g' => '', 'r' => 'r2', 'e' => 1]];
        $payload['C'] = [];

        $this->putJson(route('mythic.api.state.update'), ['version' => 1, 'state' => $payload])->assertOk();

        $this->assertSame(['Beta', 'Alpha'], MythicRoster::query()->orderBy('sort_order')->pluck('name')->all());
        $this->assertSame(0, MythicCapture::query()->count());
        $this->assertSame(1, MythicPlayer::query()->count());
    }

    public function test_invalid_states_are_rejected()
    {
        $unknownRoster = $this->statePayload();
        $unknownRoster['C']['r77'] = ['2026-11-02' => ['a' => [], 's' => []]];

        $badSala = $this->statePayload();
        $badSala['C']['r1']['2026-11-02']['s']['11S1'] = ['p' => 1];

        $badDate = $this->statePayload();
        $badDate['C']['r1']['2026-02-31'] = ['a' => [], 's' => []];

        $unknownPlayer = $this->statePayload();
        $unknownPlayer['C']['r1']['2026-11-02']['s']['7S1']['k']['j99'] = 3;

        $duplicateName = $this->statePayload();
        $duplicateName['J'][2]['n'] = 'jj';

        $badRoster = $this->statePayload();
        $badRoster['J'][0]['r'] = 'r55';

        $tooManyActive = $this->statePayload();
        $tooManyActive['J'] = [];
        foreach (range(1, 13) as $i) {
            $tooManyActive['J'][] = ['id' => "p{$i}", 'n' => "Jugador {$i}", 'g' => '', 'r' => 'r1', 'e' => 1];
        }
        $tooManyActive['C'] = [];

        $tooManyRosters = $this->statePayload();
        $tooManyRosters['R'] = [];
        foreach (range(1, 15) as $i) {
            $tooManyRosters['R'][] = ['id' => "x{$i}", 'n' => "Squad {$i}"];
        }
        $tooManyRosters['J'] = [];
        $tooManyRosters['C'] = [];

        $badPosition = $this->statePayload();
        $badPosition['C']['r1']['2026-11-02']['s']['7S1']['p'] = 120;

        $shortPositions = $this->statePayload();
        $shortPositions['cfg']['pos'] = [10, 7];

        foreach ([
            'unknownRoster' => $unknownRoster,
            'badSala' => $badSala,
            'badDate' => $badDate,
            'unknownPlayer' => $unknownPlayer,
            'duplicateName' => $duplicateName,
            'badRoster' => $badRoster,
            'tooManyActive' => $tooManyActive,
            'tooManyRosters' => $tooManyRosters,
            'badPosition' => $badPosition,
            'shortPositions' => $shortPositions,
        ] as $label => $state) {
            $this->putJson(route('mythic.api.state.update'), ['version' => null, 'state' => $state])
                ->assertUnprocessable($label);
        }

        $this->assertSame(0, MythicRoster::query()->count());
    }

    public function test_the_history_is_saved_and_loaded_back()
    {
        $this->putJson(route('mythic.api.state.update'), ['version' => null, 'state' => $this->statePayload()])->assertOk();

        $this->putJson(route('mythic.api.history.update'), ['version' => 1, 'history' => $this->historyPayload()])
            ->assertOk()
            ->assertJsonPath('version', 2);

        $response = $this->getJson(route('mythic.api.state.show'));

        $response->assertOk()
            ->assertJsonPath('history.R.0.f', '2026-09-28')
            ->assertJsonPath('history.R.0.pts', 12.5)
            ->assertJsonMissingPath('history.R.0.h')
            ->assertJsonPath('history.R.1.r', 'Alpha')
            ->assertJsonPath('history.R.1.t', [1, 0, 0, 4])
            ->assertJsonPath('history.R.1.h', [10, 20, 15, 15])
            ->assertJsonPath('history.P.0.j', 'JJ')
            ->assertJsonPath('history.P.0.g', '')
            ->assertJsonPath('history.P.1.ap', 1)
            ->assertJsonPath('history.P.1.o', 'Beta');

        $this->assertSame(2, MythicHistoryPlayerDay::query()->count());
    }

    public function test_the_history_survives_removing_players_and_rosters()
    {
        $this->putJson(route('mythic.api.state.update'), ['version' => null, 'state' => $this->statePayload()])->assertOk();
        $this->putJson(route('mythic.api.history.update'), ['version' => 1, 'history' => $this->historyPayload()])->assertOk();

        $payload = $this->statePayload();
        $payload['R'] = [['id' => 'r2', 'n' => 'Beta']];
        $payload['J'] = [];
        $payload['C'] = [];

        $this->putJson(route('mythic.api.state.update'), ['version' => 2, 'state' => $payload])->assertOk();

        $this->assertSame(2, MythicHistoryPlayerDay::query()->count());
    }

    public function test_the_history_cannot_be_saved_before_the_state_exists()
    {
        $this->putJson(route('mythic.api.history.update'), ['version' => null, 'history' => $this->historyPayload()])
            ->assertStatus(409);
    }

    public function test_invalid_history_rows_are_rejected()
    {
        $this->putJson(route('mythic.api.state.update'), ['version' => null, 'state' => $this->statePayload()])->assertOk();

        $history = $this->historyPayload();
        $history['R'][0]['f'] = '26/10/2026';

        $this->putJson(route('mythic.api.history.update'), ['version' => 1, 'history' => $history])->assertUnprocessable();

        $history = $this->historyPayload();
        $history['R'][0]['t'] = [1, 2];

        $this->putJson(route('mythic.api.history.update'), ['version' => 1, 'history' => $history])->assertUnprocessable();
    }
}
