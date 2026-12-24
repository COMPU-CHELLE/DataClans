<?php

namespace App\Support;

use App\Models\Player;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PlayerLinker
{
    /** Siguiente id de jugador con el formato del Excel: J001, J002… */
    public static function nextId(): string
    {
        $max = DB::table('game_players')
            ->where('id', 'like', 'J%')
            ->pluck('id')
            ->map(static fn (string $id): int => (int) substr($id, 1))
            ->max() ?? 0;

        return sprintf('J%03d', $max + 1);
    }

    /**
     * Enlaza la cuenta a un jugador existente o crea uno nuevo (UID + game name).
     * Si el jugador existente ya tiene otra cuenta, falla.
     */
    public static function link(User $user, ?string $playerId, ?string $uid, ?string $gameName, ?string $rosterId = null, ?string $whatsappNumber = null, ?string $playerName = null): Player
    {
        if ($playerId) {
            $player = Player::query()->lockForUpdate()->findOrFail($playerId);
            if ($player->user_id !== null && $player->user_id !== $user->id) {
                throw ValidationException::withMessages(['player_id' => 'Ese jugador ya está vinculado a otra cuenta.']);
            }
        } else {
            $player = new Player([
                'id' => self::nextId(),
                'roster_id' => $rosterId,
                'name' => trim((string) $playerName) !== '' ? trim((string) $playerName) : $user->username,
                'aliases' => [],
                'active' => true,
                'sort_order' => (int) Player::query()->max('sort_order') + 1,
            ]);
        }

        if ($uid !== null && $uid !== '') {
            $player->uid = $uid;
        }
        if ($gameName !== null && $gameName !== '') {
            $player->game_name = $gameName;
        }
        if ($whatsappNumber !== null && $whatsappNumber !== '') {
            $player->whatsapp_number = $whatsappNumber;
        }
        $player->user_id = $user->id;
        $player->save();

        return $player;
    }

    public static function unlink(User $user): void
    {
        Player::query()->where('user_id', $user->id)->update(['user_id' => null]);
    }
}
