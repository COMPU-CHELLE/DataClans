<?php

namespace App\Http\Requests\Admin;

use App\Concerns\ProfileValidationRules;
use App\Enums\Role;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class StoreUserRequest extends FormRequest
{
    use ProfileValidationRules;

    /**
     * El acceso lo controla el middleware `role:admin`.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            ...$this->profileRules(),
            'password' => ['required', 'string', Password::default()],
            'role' => ['required', Rule::enum(Role::class)],
            'player_id' => [
                Rule::requiredIf(fn (): bool => $this->input('role') === Role::Player->value),
                'nullable',
                'string',
                'exists:mythic_players,id',
                'unique:users,player_id',
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'player_id.required' => 'Elige el jugador al que pertenece este usuario.',
            'player_id.unique' => 'Ese jugador ya tiene un usuario.',
        ];
    }
}
