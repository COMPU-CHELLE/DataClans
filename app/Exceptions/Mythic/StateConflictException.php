<?php

namespace App\Exceptions\Mythic;

use RuntimeException;

/**
 * Otro usuario guardó cambios después de que este cliente cargara los datos.
 */
class StateConflictException extends RuntimeException
{
    public function __construct(string $message = 'Otro usuario guardó cambios. Recarga la página para ver los datos más recientes.')
    {
        parent::__construct($message);
    }
}
