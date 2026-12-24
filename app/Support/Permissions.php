<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Permisos configurables por el administrador para el rol Manager.
 *
 * - Admin: siempre todo.
 * - Jugador: nada de esto (tiene su propia vista restringida).
 * - Manager: lo que el admin marque; si no hay registro, está permitido.
 *   La pestaña Configuración y la importación legacy son siempre solo del admin.
 */
class Permissions
{
    public const CATALOG = [
        'Pestañas del panel' => [
            'tab.dash' => 'Dashboard',
            'tab.ros' => 'Rosters (y hojas de datos)',
            'tab.jug' => 'Jugadores',
            'tab.cie' => 'Cierre de mes',
            'tab.hist' => 'Histórico',
            'tab.ban' => 'Banners',
            'tab.asist' => 'Asistencia y grupos',
            'tab.redes' => 'Redes',
        ],
        'Datos' => [
            'state.edit' => 'Editar y guardar datos (capturas, rosters, jugadores, cierre de mes)',
            'banners.edit' => 'Editar y guardar banners',
        ],
        'Usuarios' => [
            'users.view' => 'Ver la sección Usuarios',
            'users.manage' => 'Crear y editar usuarios (incluye asignar roles)',
            'invitations.manage' => 'Crear y revocar enlaces de invitación',
        ],
    ];

    /** @var array<string, array<string, bool>> */
    private static array $cache = [];

    /** @return list<string> */
    public static function keys(): array
    {
        return array_merge(...array_map('array_keys', array_values(self::CATALOG)));
    }

    /** @return list<string> */
    public static function keysForRole(string $role): array
    {
        return $role === 'player' ? ['tab.dash', 'tab.asist', 'tab.redes'] : self::keys();
    }

    /** @return list<array{group: string, items: list<array{key: string, label: string}>}> */
    public static function catalog(): array
    {
        $groups = [];
        foreach (self::CATALOG as $group => $items) {
            $groups[] = [
                'group' => $group,
                'items' => array_map(fn (string $key, string $label): array => ['key' => $key, 'label' => $label], array_keys($items), array_values($items)),
            ];
        }

        return $groups;
    }

    /** @return list<array{group: string, items: list<array{key: string, label: string}>}> */
    public static function catalogForRole(string $role): array
    {
        if ($role !== 'player') return self::catalog();

        $items = self::CATALOG['Pestañas del panel'];
        $items['tab.redes'] = 'Redes';
        return [[
            'group' => 'Pestañas del panel',
            'items' => array_map(fn (string $key): array => ['key' => $key, 'label' => $items[$key]], self::keysForRole('player')),
        ]];
    }

    /** @return array<string, bool> */
    public static function forRole(string $role): array
    {
        if (isset(self::$cache[$role])) {
            return self::$cache[$role];
        }

        $all = array_fill_keys(self::keys(), $role === 'admin');

        if ($role === 'manager') {
            $all = array_fill_keys(self::keys(), true);
            $stored = DB::table('role_permissions')->where('role', 'manager')->pluck('allowed', 'permission');
            foreach ($stored as $permission => $allowed) {
                if (array_key_exists($permission, $all)) {
                    $all[$permission] = (bool) $allowed;
                }
            }
        }

        if ($role === 'player') {
            $all['tab.dash'] = true;
            $all['tab.asist'] = false;
            $all['tab.redes'] = true;
            $stored = DB::table('role_permissions')->where('role', 'player')->pluck('allowed', 'permission');
            foreach ($stored as $permission => $allowed) {
                if (in_array($permission, self::keysForRole('player'), true)) $all[$permission] = (bool) $allowed;
            }
        }

        return self::$cache[$role] = $all;
    }

    /** @return array<string, bool> */
    public static function forUser(User $user): array
    {
        return self::forRole((string) $user->role);
    }

    public static function allows(User $user, string $permission): bool
    {
        return self::forUser($user)[$permission] ?? false;
    }

    /** @param array<string, bool> $values */
    public static function save(string $role, array $values): void
    {
        $now = now();
        $rows = [];
        foreach (self::keysForRole($role) as $key) {
            if (array_key_exists($key, $values)) {
                $rows[] = ['role' => $role, 'permission' => $key, 'allowed' => (bool) $values[$key], 'created_at' => $now, 'updated_at' => $now];
            }
        }

        DB::table('role_permissions')->upsert($rows, ['role', 'permission'], ['allowed', 'updated_at']);
        unset(self::$cache[$role]);
    }
}
