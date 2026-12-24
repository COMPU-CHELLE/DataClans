<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class GameState extends Model
{
    protected $fillable = [
        'id',
        'legacy_imported_at',
    ];

    protected function casts(): array
    {
        return [
            'legacy_imported_at' => 'datetime',
        ];
    }
}
