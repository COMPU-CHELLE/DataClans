<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property string $id
 * @property string $name
 * @property string $game_names
 * @property string|null $roster_id
 * @property bool $active
 * @property int $sort_order
 */
class MythicPlayer extends Model
{
    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = [];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'active' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<MythicRoster, $this>
     */
    public function roster(): BelongsTo
    {
        return $this->belongsTo(MythicRoster::class, 'roster_id');
    }
}
