<?php

namespace App\Http\Controllers\Mythic;

use App\Exceptions\Mythic\CaptureReaderException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Mythic\ReadCaptureRequest;
use App\Support\Mythic\CaptureReader;
use Illuminate\Http\JsonResponse;

class MythicCaptureController extends Controller
{
    /**
     * Lee una captura de resultados y devuelve puesto, fecha y kills por jugador.
     */
    public function read(ReadCaptureRequest $request, CaptureReader $reader): JsonResponse
    {
        try {
            return response()->json($reader->read($request->file('image')));
        } catch (CaptureReaderException $exception) {
            return response()->json(['message' => $exception->getMessage()], $exception->status);
        }
    }
}
