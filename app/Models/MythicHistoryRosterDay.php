<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * Resumen de un roster en un día ya archivado.
 *
 * @property int $id
 * @property int $year
 * @property int $month
 * @property int $week
 * @property Carbon $played_on
 * @property string $roster
 */
class MythicHistoryRosterDay extends Model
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
            'points_kills' => 'float',
            'points_position' => 'float',
            'points' => 'float',
            'horarios' => 'array',
        ];
    }
}
