<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * Resultado de un jugador en un día ya archivado.
 *
 * @property int $id
 * @property int $year
 * @property int $month
 * @property int $week
 * @property Carbon $played_on
 * @property string $roster
 * @property string $player
 */
class MythicHistoryPlayerDay extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'played_on' => 'date:Y-m-d',
            'points' => 'float',
            'support' => 'boolean',
        ];
    }
}
