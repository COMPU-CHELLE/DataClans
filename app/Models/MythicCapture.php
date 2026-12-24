<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $roster_id
 * @property Carbon $played_on
 * @property string $sala
 * @property int|null $position
 */
class MythicCapture extends Model
{
    protected $guarded = [];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'played_on' => 'date:Y-m-d',
            'position' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<MythicRoster, $this>
     */
    public function roster(): BelongsTo
    {
        return $this->belongsTo(MythicRoster::class, 'roster_id');
    }

    /**
     * @return HasMany<MythicCaptureKill, $this>
     */
    public function kills(): HasMany
    {
        return $this->hasMany(MythicCaptureKill::class, 'capture_id');
    }
}
