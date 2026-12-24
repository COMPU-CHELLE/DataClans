<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GameSetting extends Model
{
    protected $fillable = ['id', 'capture_year', 'capture_month', 'kill_points'];

    protected function casts(): array
    {
        return [
            'capture_year' => 'integer',
            'capture_month' => 'integer',
            'kill_points' => 'decimal:2',
        ];
    }
}
