<?php

namespace App\Http\Requests\Mythic;

use Illuminate\Foundation\Http\FormRequest;

class UpdateMythicHistoryRequest extends FormRequest
{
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
        $period = ['required', 'integer'];

        return [
            'version' => ['nullable', 'integer', 'min:0'],
            'history' => ['required', 'array'],

            'history.R' => ['present', 'array', 'max:20000'],
            'history.R.*.y' => [...$period, 'between:2020,2100'],
            'history.R.*.m' => [...$period, 'between:1,12'],
            'history.R.*.w' => [...$period, 'between:1,53'],
            'history.R.*.f' => ['required', 'date_format:Y-m-d'],
            'history.R.*.r' => ['required', 'string', 'max:60'],
            'history.R.*.part' => ['required', 'integer', 'min:0'],
            'history.R.*.k' => ['required', 'integer', 'min:0'],
            'history.R.*.pk' => ['required', 'numeric'],
            'history.R.*.pp' => ['required', 'numeric'],
            'history.R.*.pts' => ['required', 'numeric'],
            'history.R.*.t' => ['required', 'array', 'size:4'],
            'history.R.*.t.*' => ['integer', 'min:0'],
            'history.R.*.h' => ['nullable', 'array', 'size:4'],
            'history.R.*.h.*' => ['numeric'],

            'history.P' => ['present', 'array', 'max:100000'],
            'history.P.*.y' => [...$period, 'between:2020,2100'],
            'history.P.*.m' => [...$period, 'between:1,12'],
            'history.P.*.w' => [...$period, 'between:1,53'],
            'history.P.*.f' => ['required', 'date_format:Y-m-d'],
            'history.P.*.r' => ['required', 'string', 'max:60'],
            'history.P.*.j' => ['required', 'string', 'max:60'],
            'history.P.*.g' => ['nullable', 'string', 'max:500'],
            'history.P.*.o' => ['nullable', 'string', 'max:60'],
            'history.P.*.k' => ['required', 'integer', 'min:0'],
            'history.P.*.pa' => ['required', 'integer', 'min:0'],
            'history.P.*.t' => ['required', 'integer', 'min:0'],
            'history.P.*.pts' => ['required', 'numeric'],
            'history.P.*.ap' => ['nullable', 'boolean'],
        ];
    }
}
