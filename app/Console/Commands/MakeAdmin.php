<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class MakeAdmin extends Command
{
    protected $signature = 'mythic:make-admin {username} {--email=} {--password=}';
    protected $description = 'Crea o promueve una cuenta administradora de Mythic Shadows';

    public function handle(): int
    {
        $username = Str::lower((string) $this->argument('username'));
        if (! preg_match('/^[a-z0-9_.-]{3,30}$/', $username)) {
            $this->error('El usuario debe tener 3 a 30 caracteres: letras, números, punto, guion o guion bajo.');
            return self::FAILURE;
        }

        $user = User::where('username', $username)->first();
        $password = (string) ($this->option('password') ?: $this->secret('Contraseña (mínimo 10 caracteres)'));
        if (strlen($password) < 10) {
            $this->error('La contraseña debe tener al menos 10 caracteres.');
            return self::FAILURE;
        }

        $user ??= new User();
        $user->fill(['username' => $username, 'password' => Hash::make($password), 'role' => 'admin', 'is_active' => true]);
        if ($this->option('email')) {
            $user->email = Str::lower((string) $this->option('email'));
        }
        $user->email_verified_at ??= now();
        $user->save();

        $this->info("Administrador listo: {$username}");
        return self::SUCCESS;
    }
}
