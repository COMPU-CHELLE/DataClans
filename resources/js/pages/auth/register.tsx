import { Head } from '@inertiajs/react';
import { Link } from '@inertiajs/react';
import { login } from '@/routes';

export default function Register() {
    return (
        <>
            <Head title="Registro deshabilitado" />

            <div className="flex min-h-screen items-center justify-center bg-background p-6">
                <div className="w-full max-w-md rounded-xl border p-8 text-center">
                    <h1 className="mb-3 text-2xl font-bold">
                        Registro privado
                    </h1>

                    <p className="mb-6 text-muted-foreground">
                        Para unirte a Mythic Shadows necesitas un enlace de
                        invitación generado por un administrador.
                    </p>

                    <Link
                        href={login()}
                        className="inline-block rounded-lg bg-violet-700 px-6 py-3 text-white"
                    >
                        Ir al inicio de sesión
                    </Link>
                </div>
            </div>
        </>
    );
}
