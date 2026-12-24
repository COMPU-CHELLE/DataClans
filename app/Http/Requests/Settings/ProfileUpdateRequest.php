<?php

namespace App\Http\Requests\Settings;

use App\Concerns\ProfileValidationRules;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use App\Models\Player;
use App\Models\User;

class ProfileUpdateRequest extends FormRequest
{
    use ProfileValidationRules;

    /**
     * Prepare the data for validation.
     */
    protected function prepareForValidation(): void
    {
        $normalized = [];
        if (is_string($this->input('username'))) {
            $normalized['username'] = Str::lower(trim($this->input('username')));
        }
        if (is_string($this->input('email'))) {
            $normalized['email'] = Str::lower(trim($this->input('email')));
        }
        $this->merge($normalized);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        // El correo es opcional: las cuentas del clan inician sesión con su usuario.
        $rules = [
            'username' => [
                'required', 'string', 'min:3', 'max:30', 'regex:/^[a-z0-9_.-]+$/',
                Rule::unique(User::class, 'username')->ignore($this->user()->id),
            ],
            'email' => ['nullable', 'string', 'email', 'max:255', Rule::unique(User::class)->ignore($this->user()->id)],
        ];

        // Datos de jugador: UID, nombre en el juego y redes (se guardan en `game_players`).
        if ($this->hasPlayerProfile()) {
            $rules['player_name'] = ['required', 'string', 'max:120'];
            $rules['uid'] = [
                'nullable', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/',
                Rule::unique(Player::class, 'uid')->ignore($this->user()->player?->id, 'id'),
            ];
            $rules['game_name'] = ['nullable', 'string', 'max:120'];
            $rules['whatsapp_number'] = ['nullable', 'string', 'max:30', 'regex:/^[0-9+().\s-]*$/'];
        }

        return $rules;
    }

    /** Solo las cuentas vinculadas a un jugador editan sus datos de juego. */
    public function hasPlayerProfile(): bool
    {
        $user = $this->user();

        return $user !== null && $user->player !== null;
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'uid.unique' => 'Ese UID ya está registrado por otro jugador.',
            'uid.regex' => 'El UID solo admite letras, números, guion y guion bajo.',
        ];
    }
}
