<?php

namespace App\Http\Requests\Admin;

use App\Enums\Role;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreInvitationRequest extends FormRequest
{
    /** Días de vigencia permitidos para un enlace. */
    public const DAYS = [1, 3, 7, 14, 30];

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
                'unique:users,player_id',
            ],
            'days' => ['required', 'integer', Rule::in(self::DAYS)],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'player_id.required' => 'Elige el jugador que va a usar este enlace.',
            'player_id.unique' => 'Ese jugador ya tiene un usuario.',
        ];
    }
}
