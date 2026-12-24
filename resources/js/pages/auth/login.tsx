import { Form, Head } from '@inertiajs/react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import AuthBackdrop, {
    authButton,
    authError,
    authInput,
    authLabel,
    authPanel,
} from '@/components/auth-backdrop';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { store } from '@/routes/login';

type Props = {
    status?: string;
};

export default function Login({ status }: Props) {
    useEffect(() => { if (status) toast.success(status, { id: status }); }, [status]);
    const visibleError = (message?: string) => message === 'auth.failed' ? undefined : message;

    return (
        <AuthBackdrop>
            <Head title="Iniciar sesión" />

            <div className={`w-full max-w-md ${authPanel}`}>
                <div className="mb-6 text-center">
                    <h1 className="text-3xl font-black tracking-wide text-white italic">
                        MYTHIC SHADOWS
                    </h1>
                    <p className="mt-1 text-sm text-white/60">
                        Ingresa con tu usuario, correo o nombre
                    </p>
                </div>

                <Form
                    {...store.form()}
                    resetOnSuccess={['password']}
                    className="grid gap-5"
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="username" className={authLabel}>
                                    Usuario, correo o nombre
                                </Label>
                                <Input
                                    id="username"
                                    type="text"
                                    name="username"
                                    required
                                    autoFocus
                                    tabIndex={1}
                                    autoComplete="username"
                                    placeholder="usuario, correo o nombre"
                                    className={authInput}
                                />
                                <InputError
                                    message={visibleError(errors.username)}
                                    className={authError}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="password" className={authLabel}>
                                    Contraseña
                                </Label>
                                <PasswordInput
                                    id="password"
                                    name="password"
                                    required
                                    tabIndex={2}
                                    autoComplete="current-password"
                                    placeholder="Contraseña"
                                    className={authInput}
                                />
                                <InputError
                                    message={visibleError(errors.password)}
                                    className={authError}
                                />
                            </div>

                            <button
                                type="submit"
                                tabIndex={3}
                                disabled={processing}
                                data-test="login-button"
                                className={`mt-1 inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm disabled:opacity-60 ${authButton}`}
                            >
                                {processing && <Spinner />}
                                Entrar
                            </button>
                        </>
                    )}
                </Form>
            </div>
        </AuthBackdrop>
    );
}
