<?php

namespace App\Console\Commands;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

class MythicUser extends Command
{
    /**
     * @var string
     */
    protected $signature = 'mythic:user
        {email : Correo del usuario}
        {--username= : Usuario de acceso (solo si el usuario es nuevo)}
        {--password= : Contraseña (solo si el usuario es nuevo; si no, se pide por pantalla)}
        {--role=admin : Rol: admin, manager o player}
        {--revoke : Quita el acceso a Mythic Shadows en lugar de darlo}';

    /**
     * @var string
     */
    protected $description = 'Crea un usuario con rol en Mythic Shadows, o cambia/quita el rol de uno existente';

    public function handle(): int
    {
        $email = (string) $this->argument('email');
        $user = User::query()->where('email', $email)->first();

        if ($this->option('revoke')) {
            if ($user === null) {
                $this->components->error("No existe un usuario con el correo {$email}.");

                return self::FAILURE;
            }

            $user->forceFill(['role' => null])->save();
            $this->components->info("Se quitó el acceso a {$email}.");

            return self::SUCCESS;
        }

        $role = Role::tryFrom((string) $this->option('role'));

        if ($role === null) {
            $this->components->error('El rol debe ser admin, manager o player.');

            return self::FAILURE;
        }

        if ($user === null) {
            $username = strtolower(trim((string) ($this->option('username') ?: $this->ask('Usuario de acceso'))));
            $password = $this->option('password') ?: $this->secret('Contraseña');

            $validator = Validator::make(
                ['username' => $username, 'email' => $email, 'password' => $password],
                [
                    'username' => ['required', 'string', 'min:3', 'max:30', 'regex:/^[a-z0-9_.-]+$/', 'unique:users,username'],
                    'email' => ['required', 'email', 'max:255'],
                    'password' => ['required', 'string', Password::defaults()],
                ],
            );

            if ($validator->fails()) {
                foreach ($validator->errors()->all() as $error) {
                    $this->components->error($error);
                }

                return self::FAILURE;
            }

            $user = new User(['username' => $username, 'email' => $email, 'password' => $password]);
        } elseif ($this->option('username')) {
            $username = strtolower(trim((string) $this->option('username')));
            $user->username = $username;
        }

        $user->forceFill([
            'role' => $role,
            'email_verified_at' => $user->email_verified_at ?? now(),
        ])->save();

        $this->components->info("{$email} ahora es {$role->label()} en Mythic Shadows.");

        return self::SUCCESS;
    }
}
