import { Head, Link, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';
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

type Props = {
    token: string;
    roster: string | null;
    clanTag: string;
};

const SPECS: { field: string; text: string }[] = [
    { field: 'Nombre real del jugador', text: 'Nombre que guardaremos en la ficha del jugador.' },
    { field: 'Usuario de acceso', text: 'Nombre único que usarás para iniciar sesión. Solo letras sin acentos, números, punto, guion y guion bajo.' },
    { field: 'Nick del juego', text: 'Nombre que aparecerá en las listas y estadísticas del juego. Puede ser distinto de tu usuario de acceso.' },
    { field: 'WhatsApp', text: 'Número con código de país para que el clan pueda contactarte.' },
    { field: 'Correo', text: 'Correo con el que quedarás registrado.' },
    {
        field: 'ROL',
        text: 'Siempre será Jugador. Los Manager los adiciona el Admin.',
    },
    { field: 'UID', text: 'El UID de tu cuenta del juego.' },
    { field: 'Contraseña', text: 'Mínimo 10 caracteres.' },
    { field: 'Confirmar contraseña', text: 'Repite la contraseña.' },
];

export default function InvitationRegister({ token, roster, clanTag }: Props) {
    const form = useForm({
        player_name: '',
        username: '',
        game_name: '',
        whatsapp_number: '',
        email: '',
        uid: '',
        password: '',
        password_confirmation: '',
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post(`/invite/${token}`, {
            onFinish: () => form.reset('password', 'password_confirmation'),
        });
    };

    const err = form.errors;
    const typedNick = form.data.game_name.trim();
    const previewNick = !typedNick || !clanTag || typedNick.toLocaleLowerCase().startsWith(clanTag.toLocaleLowerCase())
        ? typedNick
        : `${clanTag}${typedNick}`;

    return (
        <AuthBackdrop logoSize={96}>
            <Head title="Registro al clan" />

            <div className="grid w-full max-w-5xl gap-6 lg:grid-cols-2 lg:items-stretch">
                {/* Izquierda: especificación de cada campo */}
                <aside
                    className={`order-2 lg:order-1 ${authPanel} flex flex-col`}
                >
                    <h2 className="text-2xl font-black tracking-wide text-white italic">
                        CÓMO LLENAR EL FORMULARIO
                    </h2>
                    <p className="mt-1 mb-5 text-sm text-white/60">
                        Esto es lo que debes escribir en cada campo.
                    </p>

                    <dl className="grid gap-3">
                        {SPECS.map((s) => (
                            <div
                                key={s.field}
                                className="rounded-lg border border-violet-400/20 bg-violet-950/30 px-4 py-3"
                            >
                                <dt className="text-sm font-bold text-violet-300">
                                    {s.field}
                                </dt>
                                <dd className="mt-0.5 text-sm text-white/80">
                                    {s.text}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </aside>

                {/* Derecha: formulario */}
                <main className={`order-1 lg:order-2 ${authPanel}`}>
                    <h1 className="text-3xl font-black tracking-wide text-white italic">
                        ÚNETE A MYTHIC SHADOWS
                    </h1>
                    <p className="mt-1 mb-6 text-sm text-white/60">
                        Crea tu cuenta{roster ? ` · Roster ${roster}` : ''}.
                    </p>

                    <form onSubmit={submit} className="grid gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="player_name" className={authLabel}>
                                Nombre real del jugador
                            </Label>
                            <Input
                                id="player_name"
                                name="player_name"
                                required
                                autoFocus
                                autoComplete="name"
                                maxLength={120}
                                placeholder="Nombre real"
                                value={form.data.player_name}
                                onChange={(e) =>
                                    form.setData('player_name', e.target.value)
                                }
                                className={authInput}
                            />
                            <InputError message={err.player_name} className={authError} />
                        </div>

                        <div className="grid gap-2">
                            <Label htmlFor="username" className={authLabel}>
                                Usuario de acceso
                            </Label>
                            <Input
                                id="username"
                                name="username"
                                required
                                autoComplete="username"
                                minLength={3}
                                maxLength={30}
                                pattern="[A-Za-z0-9_.-]+"
                                placeholder="ejemplo.usuario"
                                value={form.data.username}
                                onChange={(e) =>
                                    form.setData('username', e.target.value)
                                }
                                className={authInput}
                            />
                            <InputError
                                message={err.username}
                                className={authError}
                            />
                        </div>

                        <div className="grid gap-2">
                            <Label htmlFor="game_name" className={authLabel}>
                                Nick del juego
                            </Label>
                            <Input
                                id="game_name"
                                name="game_name"
                                required
                                maxLength={120}
                                placeholder="Nick visible en el juego"
                                value={form.data.game_name}
                                onChange={(e) => form.setData('game_name', e.target.value)}
                                className={authInput}
                            />
                            <InputError message={err.game_name} className={authError} />
                            {clanTag && <p className="text-xs text-white/60">Con el tag del clan se guardará como: <strong className="text-white">{previewNick || `${clanTag}tu nick`}</strong></p>}
                        </div>

                        <div className="grid gap-2">
                            <Label htmlFor="whatsapp_number" className={authLabel}>WhatsApp</Label>
                            <Input id="whatsapp_number" name="whatsapp_number" type="tel" maxLength={30} placeholder="+57 300 123 4567" value={form.data.whatsapp_number} onChange={(e) => form.setData('whatsapp_number', e.target.value)} className={authInput} />
                            <InputError message={err.whatsapp_number} className={authError} />
                        </div>

                        <div className="grid gap-2">
                            <Label htmlFor="email" className={authLabel}>
                                Correo
                            </Label>
                            <Input
                                id="email"
                                name="email"
                                type="email"
                                required
                                autoComplete="email"
                                placeholder="Correo a registrar"
                                value={form.data.email}
                                onChange={(e) =>
                                    form.setData('email', e.target.value)
                                }
                                className={authInput}
                            />
                            <InputError message={err.email} className={authError} />
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label htmlFor="role" className={authLabel}>
                                    ROL
                                </Label>
                                <Input
                                    id="role"
                                    value="Jugador"
                                    readOnly
                                    disabled
                                    className={authInput}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="uid" className={authLabel}>
                                    UID
                                </Label>
                                <Input
                                    id="uid"
                                    name="uid"
                                    required
                                    inputMode="text"
                                    autoComplete="off"
                                    maxLength={40}
                                    placeholder="UID del juego"
                                    value={form.data.uid}
                                    onChange={(e) =>
                                        form.setData('uid', e.target.value)
                                    }
                                    className={authInput}
                                />
                                <InputError
                                    message={err.uid}
                                    className={authError}
                                />
                            </div>
                        </div>

                        <div className="grid gap-2">
                            <Label htmlFor="password" className={authLabel}>
                                Contraseña
                            </Label>
                            <PasswordInput
                                id="password"
                                name="password"
                                required
                                minLength={10}
                                autoComplete="new-password"
                                placeholder="Contraseña"
                                value={form.data.password}
                                onChange={(e) =>
                                    form.setData('password', e.target.value)
                                }
                                className={authInput}
                            />
                            <InputError
                                message={err.password}
                                className={authError}
                            />
                        </div>

                        <div className="grid gap-2">
                            <Label
                                htmlFor="password_confirmation"
                                className={authLabel}
                            >
                                Confirmar contraseña
                            </Label>
                            <PasswordInput
                                id="password_confirmation"
                                name="password_confirmation"
                                required
                                autoComplete="new-password"
                                placeholder="Confirmar contraseña"
                                value={form.data.password_confirmation}
                                onChange={(e) =>
                                    form.setData(
                                        'password_confirmation',
                                        e.target.value,
                                    )
                                }
                                className={authInput}
                            />
                            <InputError
                                message={err.password_confirmation}
                                className={authError}
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={form.processing}
                            data-test="accept-invitation-button"
                            className={`mt-2 inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm disabled:opacity-60 ${authButton}`}
                        >
                            {form.processing && <Spinner />}
                            Crear mi cuenta
                        </button>

                        <p className="text-center text-sm text-white/60">
                            ¿Ya tienes cuenta?{' '}
                            <Link
                                href="/login"
                                className="font-semibold text-violet-300 underline underline-offset-4 hover:text-violet-200"
                            >
                                Inicia sesión
                            </Link>
                        </p>
                    </form>
                </main>
            </div>
        </AuthBackdrop>
    );
}
