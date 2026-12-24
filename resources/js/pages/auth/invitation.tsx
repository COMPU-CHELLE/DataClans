import { Form, Head } from '@inertiajs/react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { login } from '@/routes';

type Props = {
    valid: boolean;
    reason?: string;
    token?: string;
    roleLabel?: string;
    playerName?: string | null;
    passwordRules?: string;
};

export default function Invitation({
    valid,
    reason,
    token,
    roleLabel,
    playerName,
    passwordRules,
}: Props) {
    if (!valid) {
        return (
            <>
                <Head title="Invitación no válida" />
                <div className="flex flex-col gap-4 text-center">
                    <p className="text-sm font-medium">{reason}</p>
                    <p className="text-sm text-muted-foreground">
                        Pídele a un administrador un enlace nuevo.
                    </p>
                    <TextLink href={login()}>Ir a iniciar sesión</TextLink>
                </div>
            </>
        );
    }

    return (
        <>
            <Head title="Únete a Mythic Shadows" />
            <p className="mb-6 text-center text-sm text-muted-foreground">
                Entrarás como <strong>{roleLabel}</strong>
                {playerName ? (
                    <>
                        {' '}
                        (jugador <strong>{playerName}</strong>)
                    </>
                ) : null}
                .
            </p>
            <Form
                action={`/invitations/${token}`}
                method="post"
                resetOnSuccess={['password', 'password_confirmation']}
                disableWhileProcessing
                className="flex flex-col gap-6"
            >
                {({ processing, errors }) => (
                    <>
                        <div className="grid gap-6">
                            <div className="grid gap-2">
                                <Label htmlFor="name">Nombre</Label>
                                <Input
                                    id="name"
                                    type="text"
                                    required
                                    autoFocus
                                    tabIndex={1}
                                    autoComplete="name"
                                    name="name"
                                    placeholder="Tu nombre"
                                />
                                <InputError
                                    message={errors.name}
                                    className="mt-2"
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email">Correo</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    required
                                    tabIndex={2}
                                    autoComplete="email"
                                    name="email"
                                    placeholder="email@example.com"
                                />
                                <InputError message={errors.email} />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="password">Contraseña</Label>
                                <PasswordInput
                                    id="password"
                                    required
                                    tabIndex={3}
                                    autoComplete="new-password"
                                    name="password"
                                    placeholder="Contraseña"
                                    passwordrules={passwordRules}
                                />
                                <InputError message={errors.password} />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="password_confirmation">
                                    Confirmar contraseña
                                </Label>
                                <PasswordInput
                                    id="password_confirmation"
                                    required
                                    tabIndex={4}
                                    autoComplete="new-password"
                                    name="password_confirmation"
                                    placeholder="Confirmar contraseña"
                                    passwordrules={passwordRules}
                                />
                                <InputError
                                    message={errors.password_confirmation}
                                />
                            </div>

                            <Button
                                type="submit"
                                className="mt-2 w-full"
                                tabIndex={5}
                                data-test="accept-invitation-button"
                            >
                                {processing && <Spinner />}
                                Crear mi cuenta
                            </Button>
                        </div>

                        <div className="text-center text-sm text-muted-foreground">
                            ¿Ya tienes cuenta?{' '}
                            <TextLink href={login()} tabIndex={6}>
                                Inicia sesión
                            </TextLink>
                        </div>
                    </>
                )}
            </Form>
        </>
    );
}

Invitation.layout = {
    title: 'Únete a Mythic Shadows',
    description: 'Crea tu cuenta con la invitación que te dio un administrador',
};
