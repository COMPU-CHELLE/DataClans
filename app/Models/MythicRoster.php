<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property string $id
 * @property string $name
 * @property int $sort_order
 */
class MythicRoster extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = [];

    /**
     * @return HasMany<MythicPlayer, $this>
     */
    public function players(): HasMany
    {
        return $this->hasMany(MythicPlayer::class, 'roster_id');
    }

    /**
     * @return HasMany<MythicCapture, $this>
     */
    public function captures(): HasMany
    {
        return $this->hasMany(MythicCapture::class, 'roster_id');
    }
}
