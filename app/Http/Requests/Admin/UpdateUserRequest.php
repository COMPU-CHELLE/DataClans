<?php

namespace App\Http\Requests\Admin;

use App\Enums\Role;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateUserRequest extends FormRequest
{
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
            'role' => ['required', Rule::enum(Role::class)],
            'player_id' => [
                Rule::requiredIf(fn (): bool => $this->input('role') === Role::Player->value),
                'nullable',
                'string',
                'exists:mythic_players,id',
                Rule::unique('users', 'player_id')->ignore($this->route('user')),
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
