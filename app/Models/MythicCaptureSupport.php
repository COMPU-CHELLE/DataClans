<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $roster_id
 * @property Carbon $played_on
 * @property string $player_id
 */
class MythicCaptureSupport extends Model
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
        ];
    }

    /**
     * @return BelongsTo<MythicPlayer, $this>
     */
    public function player(): BelongsTo
    {
        return $this->belongsTo(MythicPlayer::class, 'player_id');
    }
}
