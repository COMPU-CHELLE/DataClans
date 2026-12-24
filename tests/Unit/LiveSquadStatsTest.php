<?php

namespace Tests\Unit;

use App\Support\LiveSquadStats;
use PHPUnit\Framework\TestCase;

class LiveSquadStatsTest extends TestCase
{
    public function test_it_totals_each_squad_day_without_exposing_players(): void
    {
        $cfg = ['vk' => 1, 'pos' => [10, 7, 4, 2], 'slotKills' => [1, 1, 1, 1, 1, 1, 1, 1]];
        $rows = LiveSquadStats::rows(
            [
                'r1' => ['2026-11-10' => ['a' => [], 's' => [
                    '7S1' => ['p' => 1, 'k' => ['j1' => 9, 'j2' => 3]],
                    '7S2' => ['p' => 3, 'k' => ['j1' => 4]],
                    '8S1' => [],
                ]]],
                'r9' => ['2026-11-10' => ['a' => [], 's' => ['7S1' => ['p' => 1]]]],
            ],
            [
                ['id' => 'j1', 'r' => 'r1', 'e' => 1],
                ['id' => 'j2', 'r' => 'r1', 'e' => 1],
            ],
            [['id' => 'r1', 'n' => 'Alpha']],
            $cfg,
        );

        $this->assertCount(1, $rows, 'Un roster desconocido no genera filas.');
        $row = $rows[0];
        $this->assertSame('Alpha', $row['r']);
        $this->assertSame(2, $row['part']);
        $this->assertSame(16, $row['k']);
        $this->assertSame([1, 0, 1, 0], $row['t']);
        $this->assertEquals(10 + 4 + 16, $row['pts']);
        $this->assertSame(46, $row['w']);
        $this->assertArrayNotHasKey('j', $row);
        $this->assertArrayNotHasKey('k_by_player', $row);
    }

    public function test_support_players_of_the_day_count_for_the_squad(): void
    {
        $rows = LiveSquadStats::rows(
            ['r1' => ['2026-11-11' => ['a' => ['apoyo'], 's' => ['7S1' => ['p' => 2, 'k' => ['apoyo' => 5]]]]]],
            [],
            [['id' => 'r1', 'n' => 'Alpha']],
            ['vk' => 2, 'pos' => [10, 7]],
        );

        $this->assertSame(5, $rows[0]['k']);
        $this->assertEquals(7 + 10, $rows[0]['pts']);
    }
}
