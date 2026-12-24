<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PositionScore extends Model
{
    public $incrementing = false;

    protected $primaryKey = 'placement';

    protected $keyType = 'int';

    protected $fillable = ['placement', 'points'];

    protected function casts(): array
    {
        return [
            'placement' => 'integer',
            'points' => 'decimal:2',
        ];
    }
}
