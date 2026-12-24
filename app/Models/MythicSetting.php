<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * @property int $id
 * @property int $year
 * @property int $month
 * @property float $kill_value
 * @property array<int, int|float> $positions
 * @property bool $imported
 * @property int $version
 */
class MythicSetting extends Model
{
    protected $guarded = [];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'year' => 'integer',
            'month' => 'integer',
            'kill_value' => 'float',
            'positions' => 'array',
            'imported' => 'boolean',
            'version' => 'integer',
        ];
    }
}
