<?php

namespace App\Http\Requests\Mythic;

use Illuminate\Foundation\Http\FormRequest;

class ReadCaptureRequest extends FormRequest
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
        return [
            // Anthropic acepta hasta 5 MB por imagen.
            'image' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,gif', 'max:5120'],
        ];
    }
}
