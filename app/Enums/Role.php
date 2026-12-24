<?php

namespace App\Enums;

enum Role: string
{
    case Admin = 'admin';
    case Manager = 'manager';
    case Player = 'player';

    public function label(): string
    {
        return match ($this) {
            self::Admin => 'Administrador',
            self::Manager => 'Manager',
            self::Player => 'Jugador',
        };
    }

    /**
     * Captura datos, cierra el mes y gestiona rosters, jugadores y banners.
     */
    public function canManage(): bool
    {
        return $this !== self::Player;
    }

    /**
     * Cambia la configuración, administra usuarios y crea invitaciones.
     * (Los managers solo pueden ver la lista de usuarios.)
     */
    public function canAdminister(): bool
    {
        return $this === self::Admin;
    }
}
