<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $capture_id
 * @property string $player_id
 * @property int $kills
 */
class MythicCaptureKill extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    /**
     * @return BelongsTo<MythicCapture, $this>
     */
    public function capture(): BelongsTo
    {
        return $this->belongsTo(MythicCapture::class, 'capture_id');
    }

    /**
     * @return BelongsTo<MythicPlayer, $this>
     */
    public function player(): BelongsTo
    {
        return $this->belongsTo(MythicPlayer::class, 'player_id');
    }
}
