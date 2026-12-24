<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Player extends Model
{
    /** Redes que se pueden guardar en `socials`. */
    public const SOCIAL_NETWORKS = ['instagram', 'tiktok', 'facebook', 'youtube', 'twitch', 'kick', 'gosh', 'discord', 'x'];

    protected $table = 'game_players';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['id', 'uid', 'user_id', 'roster_id', 'name', 'game_name', 'aliases', 'socials', 'share_socials', 'active', 'sort_order'];

    protected function casts(): array
    {
        return [
            'aliases' => 'array',
            'socials' => 'array',
            'active' => 'boolean',
            'share_socials' => 'boolean',
        ];
    }

    public function roster(): BelongsTo
    {
        return $this->belongsTo(Roster::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
