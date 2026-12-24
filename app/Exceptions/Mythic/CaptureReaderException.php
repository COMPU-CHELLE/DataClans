<?php

namespace App\Exceptions\Mythic;

use RuntimeException;

/**
 * La lectura de una captura no se pudo completar.
 */
class CaptureReaderException extends RuntimeException
{
    public function __construct(string $message, public readonly int $status = 502)
    {
        parent::__construct($message);
    }
}
