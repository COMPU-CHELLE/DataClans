<?php

namespace Tests\Feature\Mythic;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class MythicCaptureReadTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->actingAs(User::factory()->admin()->create());
        config(['services.anthropic.key' => 'test-key', 'services.anthropic.model' => 'claude-sonnet-5-5']);
    }

    private function image(string $name = 'captura.png'): UploadedFile
    {
        // PNG válido de 1×1 píxel.
        return UploadedFile::fake()->createWithContent(
            $name,
            (string) base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
        );
    }

    public function test_a_capture_is_read_and_normalized()
    {
        Http::fake(['api.anthropic.com/*' => Http::response(['content' => [[
            'type' => 'text',
            'text' => "Aquí está:\n```json\n".json_encode([
                'puesto' => 15,
                'fecha' => '2026-11-12 22:06:42',
                'jugadores' => [
                    ['juego' => 'Alirio', 'kills' => 4],
                    ['juego' => 'CODFAB', 'kills' => '5'],
                    ['juego' => 'LVCIFER', 'kills' => 0],
                    ['juego' => '', 'kills' => 3],
                    ['juego' => 'Sin kills', 'kills' => null],
                ],
            ])."\n```",
        ]]])]);

        $this->postJson(route('mythic.api.captures.read'), ['image' => $this->image()])
            ->assertOk()
            ->assertExactJson([
                'puesto' => 15,
                'fecha' => '2026-11-12 22:06:42',
                'jugadores' => [
                    ['juego' => 'Alirio', 'kills' => 4],
                    ['juego' => 'CODFAB', 'kills' => 5],
                    ['juego' => 'LVCIFER', 'kills' => 0],
                    ['juego' => 'Sin kills', 'kills' => null],
                ],
            ]);

        Http::assertSent(function (Request $request): bool {
            $content = $request['messages'][0]['content'];

            return $request->url() === 'https://api.anthropic.com/v1/messages'
                && $request->hasHeader('x-api-key', 'test-key')
                && $request->hasHeader('anthropic-version', '2023-06-01')
                && $request['model'] === 'claude-sonnet-5-5'
                && $content[0]['type'] === 'image'
                && $content[0]['source']['media_type'] === 'image/png'
                && $content[0]['source']['data'] !== ''
                && str_contains($content[1]['text'], 'Call of Duty Mobile');
        });
    }

    public function test_invalid_values_in_the_answer_are_discarded()
    {
        Http::fake(['api.anthropic.com/*' => Http::response(['content' => [[
            'type' => 'text',
            'text' => json_encode(['puesto' => 'x', 'fecha' => 'ayer', 'jugadores' => 'nadie']),
        ]]])]);

        $this->postJson(route('mythic.api.captures.read'), ['image' => $this->image()])
            ->assertOk()
            ->assertExactJson(['puesto' => null, 'fecha' => null, 'jugadores' => []]);
    }

    public function test_an_answer_without_json_is_reported()
    {
        Http::fake(['api.anthropic.com/*' => Http::response(['content' => [['type' => 'text', 'text' => 'No veo la imagen']]])]);

        $this->postJson(route('mythic.api.captures.read'), ['image' => $this->image()])->assertStatus(422);
    }

    public function test_a_missing_api_key_is_reported()
    {
        config(['services.anthropic.key' => null]);
        Http::fake();

        $this->postJson(route('mythic.api.captures.read'), ['image' => $this->image()])
            ->assertStatus(503)
            ->assertJsonPath('message', 'La lectura de capturas no está configurada: falta ANTHROPIC_API_KEY en el servidor.');

        Http::assertNothingSent();
    }

    public function test_an_upstream_failure_is_reported()
    {
        Http::fake(['api.anthropic.com/*' => Http::response(['error' => 'overloaded'], 529)]);

        $this->postJson(route('mythic.api.captures.read'), ['image' => $this->image()])->assertStatus(502);
    }

    public function test_only_images_are_accepted()
    {
        Http::fake();

        $this->postJson(route('mythic.api.captures.read'), ['image' => UploadedFile::fake()->createWithContent('nota.txt', 'hola')])
            ->assertUnprocessable();
        $this->postJson(route('mythic.api.captures.read'), [])->assertUnprocessable();

        Http::assertNothingSent();
    }
}
