<?php

namespace App\Http\Requests\Mythic;

use App\Support\Mythic\StateRepository;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

class UpdateMythicStateRequest extends FormRequest
{
    public const MAX_ACTIVE_PER_ROSTER = 12;

    /**
     * El acceso a Mythic Shadows lo controla el middleware `mythic`.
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
        $id = ['required', 'string', 'regex:/^[A-Za-z][A-Za-z0-9_-]{0,39}$/', 'distinct'];

        return [
            'version' => ['nullable', 'integer', 'min:0'],
            'state' => ['required', 'array'],

            'state.cfg' => ['required', 'array'],
            'state.cfg.y' => ['required', 'integer', 'between:2020,2100'],
            'state.cfg.m' => ['required', 'integer', 'between:1,12'],
            'state.cfg.vk' => ['nullable', 'numeric', 'min:0', 'max:1000'],
            'state.cfg.pos' => ['required', 'array', 'size:25'],
            'state.cfg.pos.*' => ['required', 'numeric', 'min:0', 'max:1000'],
            'state.imp' => ['nullable', 'boolean'],

            'state.R' => ['present', 'array', 'max:14'],
            'state.R.*.id' => $id,
            'state.R.*.n' => ['required', 'string', 'max:60', 'distinct:ignore_case'],

            'state.J' => ['present', 'array', 'max:300'],
            'state.J.*.id' => $id,
            'state.J.*.n' => ['required', 'string', 'max:60', 'distinct:ignore_case'],
            'state.J.*.g' => ['nullable', 'string', 'max:500'],
            'state.J.*.r' => ['nullable', 'string', 'max:40'],
            'state.J.*.e' => ['required', 'boolean'],

            'state.C' => ['present', 'array'],
            'state.C.*' => ['array'],
            'state.C.*.*' => ['array'],
            'state.C.*.*.a' => ['nullable', 'array'],
            'state.C.*.*.a.*' => ['string', 'max:40'],
            'state.C.*.*.s' => ['nullable', 'array'],
            'state.C.*.*.s.*' => ['array'],
            'state.C.*.*.s.*.p' => ['nullable', 'integer', 'between:1,99'],
            'state.C.*.*.s.*.k' => ['nullable', 'array'],
            'state.C.*.*.s.*.k.*' => ['integer', 'between:0,200'],
        ];
    }

    /**
     * Comprobaciones de integridad que dependen de varios campos a la vez.
     *
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $rosterIds = array_flip(array_column($this->input('state.R', []), 'id'));
                $players = $this->input('state.J', []);
                $playerIds = array_flip(array_column($players, 'id'));
                $active = [];

                foreach ($players as $player) {
                    $rosterId = $player['r'] ?? null;

                    if ($rosterId !== null && $rosterId !== '' && ! isset($rosterIds[$rosterId])) {
                        $validator->errors()->add('state.J', "El jugador {$player['n']} apunta a un roster que no existe.");

                        continue;
                    }

                    if ($player['e'] && $rosterId) {
                        $active[$rosterId] = ($active[$rosterId] ?? 0) + 1;

                        if ($active[$rosterId] > self::MAX_ACTIVE_PER_ROSTER) {
                            $validator->errors()->add('state.J', 'Un squad no puede tener más de '.self::MAX_ACTIVE_PER_ROSTER.' jugadores activos.');
                        }
                    }
                }

                foreach ($this->input('state.C', []) as $rosterId => $days) {
                    if (! isset($rosterIds[$rosterId])) {
                        $validator->errors()->add('state.C', "La captura apunta a un roster que no existe ({$rosterId}).");

                        continue;
                    }

                    foreach ($days as $date => $day) {
                        if (! $this->isValidDate((string) $date)) {
                            $validator->errors()->add('state.C', "Fecha de captura inválida: {$date}.");

                            continue;
                        }

                        foreach ($day['a'] ?? [] as $playerId) {
                            if (! isset($playerIds[$playerId])) {
                                $validator->errors()->add('state.C', "Jugador de apoyo desconocido ({$playerId}).");
                            }
                        }

                        foreach ($day['s'] ?? [] as $sala => $entry) {
                            if (! in_array($sala, StateRepository::SALAS, true)) {
                                $validator->errors()->add('state.C', "Sala desconocida ({$sala}).");
                            }

                            foreach (array_keys($entry['k'] ?? []) as $playerId) {
                                if (! isset($playerIds[$playerId])) {
                                    $validator->errors()->add('state.C', "Jugador desconocido en una captura ({$playerId}).");
                                }
                            }
                        }
                    }
                }
            },
        ];
    }

    private function isValidDate(string $date): bool
    {
        return preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $m) === 1
            && checkdate((int) $m[2], (int) $m[3], (int) $m[1]);
    }
}
