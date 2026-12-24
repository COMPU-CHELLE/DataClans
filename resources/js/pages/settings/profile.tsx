import { Form, Head, usePage } from '@inertiajs/react';
import { Link } from '@inertiajs/react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import DeleteUser from '@/components/delete-user';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { edit } from '@/routes/profile';
import type { Auth } from '@/types';
import { send } from '@/routes/verification';

type PageProps = {
    auth: Auth;
};

type PlayerProfile = {
    player_name: string;
    uid: string;
    game_name: string;
    whatsapp_number: string;
};

export default function Profile({
    mustVerifyEmail,
    status,
    player,
}: {
    mustVerifyEmail: boolean;
    status?: string;
    player?: PlayerProfile | null;
}) {
    const { auth } = usePage<PageProps>().props;

    return (
        <>
            <Head title="Profile settings" />

            <h1 className="sr-only">Profile settings</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Profile"
                    description={player ? 'Actualiza tu usuario de acceso, correo y ficha de jugador' : 'Actualiza tu usuario de acceso y correo'}
                />

                {!player && (
                    <section className="space-y-2 rounded-lg border p-4 text-sm">
                        <h2 className="font-semibold">Mis redes</h2>
                        <p className="text-muted-foreground">
                            La sección Redes está en el menú de usuario y aparece para Managers y Jugadores con un jugador vinculado. Los administradores no pueden editar redes.
                        </p>
                        {auth.user.role !== 'admin' && (
                            <p className="text-muted-foreground">Pide al administrador que vincule tu cuenta con tu jugador.</p>
                        )}
                    </section>
                )}

                <Form
                    {...ProfileController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    className="space-y-6"
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="username">Usuario de acceso</Label>

                                <Input
                                    id="username"
                                    className="mt-1 block w-full"
                                    defaultValue={auth.user.username}
                                    name="username"
                                    required
                                    minLength={3}
                                    maxLength={30}
                                    pattern="[A-Za-z0-9_.-]+"
                                    autoComplete="username"
                                    placeholder="Usuario para iniciar sesión"
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.username}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email">Email address</Label>

                                <Input
                                    id="email"
                                    type="email"
                                    className="mt-1 block w-full"
                                    defaultValue={auth.user.email}
                                    name="email"
                                    
                                    autoComplete="username"
                                    placeholder="Email address"
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.email}
                                />
                            </div>

                            {player && (
                                <div className="space-y-6 rounded-lg border p-4">
                                    <Heading
                                        variant="small"
                                        title="Datos de jugador"
                                    description="Actualiza tu nombre real, nick, UID y WhatsApp. Para tus redes, usa la sección Redes del menú de usuario."
                                    />

                                    <div className="grid gap-2">
                                        <Label htmlFor="player_name">Nombre real del jugador</Label>
                                        <Input id="player_name" name="player_name" className="mt-1 block w-full" defaultValue={player.player_name} maxLength={120} required placeholder="Nombre real" />
                                        <InputError className="mt-2" message={errors.player_name} />
                                    </div>

                                    <div className="grid gap-2">
                                        <Label htmlFor="whatsapp_number">WhatsApp</Label>
                                        <Input id="whatsapp_number" name="whatsapp_number" type="tel" className="mt-1 block w-full" defaultValue={player.whatsapp_number} maxLength={30} placeholder="+57 300 123 4567" />
                                        <InputError className="mt-2" message={errors.whatsapp_number} />
                                    </div>

                                    <div className="grid gap-2">
                                        <Label htmlFor="game_name">
                                            Nick del juego
                                        </Label>
                                        <Input
                                            id="game_name"
                                            name="game_name"
                                            className="mt-1 block w-full"
                                            defaultValue={player.game_name}
                                            maxLength={120}
                                            placeholder="Como aparece en el juego"
                                        />
                                        <InputError
                                            className="mt-2"
                                            message={errors.game_name}
                                        />
                                    </div>

                                    <div className="grid gap-2">
                                        <Label htmlFor="uid">UID</Label>
                                        <Input
                                            id="uid"
                                            name="uid"
                                            className="mt-1 block w-full"
                                            defaultValue={player.uid}
                                            maxLength={40}
                                            inputMode="numeric"
                                            placeholder="Tu UID de Call of Duty Mobile"
                                        />
                                        <InputError
                                            className="mt-2"
                                            message={errors.uid}
                                        />
                                    </div>

                                </div>
                            )}

                            {mustVerifyEmail &&
                                auth.user.email_verified_at === null && (
                                    <div>
                                        <p className="-mt-4 text-sm text-muted-foreground">
                                            Your email address is unverified.{' '}
                                            <Link
                                                href={send()}
                                                as="button"
                                                className="text-foreground underline decoration-neutral-300 underline-offset-4 transition-colors duration-300 ease-out hover:decoration-current! dark:decoration-neutral-500"
                                            >
                                                Click here to re-send the
                                                verification email.
                                            </Link>
                                        </p>

                                        {status ===
                                            'verification-link-sent' && (
                                            <div className="mt-2 text-sm font-medium text-green-600">
                                                A new verification link has been
                                                sent to your email address.
                                            </div>
                                        )}
                                    </div>
                                )}

                            <div className="flex items-center gap-4">
                                <Button
                                    disabled={processing}
                                    data-test="update-profile-button"
                                >
                                    Save
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </div>

            <DeleteUser />
        </>
    );
}

Profile.layout = {
    breadcrumbs: [
        {
            title: 'Profile settings',
            href: edit(),
        },
    ],
};
