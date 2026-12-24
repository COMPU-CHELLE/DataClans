import { Head, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';

type Props = {
    playerName: string;
    gameName: string | null;
    socials: Record<string, string>;
    shareSocials: boolean;
    networks: string[];
};

const LABELS: Record<string, { label: string; placeholder: string }> = {
    instagram: { label: 'Instagram', placeholder: 'Usuario o enlace' },
    tiktok: { label: 'TikTok', placeholder: 'Usuario o enlace' },
    facebook: { label: 'Facebook', placeholder: 'Usuario o enlace' },
    youtube: { label: 'YouTube', placeholder: 'Canal o enlace' },
    twitch: { label: 'Twitch', placeholder: 'Usuario o enlace' },
    kick: { label: 'Kick', placeholder: 'Usuario o enlace' },
    gosh: { label: 'Gosh', placeholder: 'Usuario o enlace' },
    discord: { label: 'Discord', placeholder: 'Usuario o enlace' },
    x: { label: 'X', placeholder: 'Usuario o enlace' },
};

export default function MyNetworks({ playerName, gameName, socials, shareSocials, networks }: Props) {
    const form = useForm({ socials, share_socials: shareSocials });
    const submit = (event: FormEvent) => {
        event.preventDefault();
        form.put('/my-networks', { preserveScroll: true });
    };

    return (
        <>
            <Head title="Mis redes" />
            <main className="mx-auto max-w-3xl space-y-6 p-6">
                <header>
                    <h1 className="text-2xl font-bold">Mis redes</h1>
                    <p className="text-sm text-muted-foreground">
                        {playerName}{gameName ? ` · ${gameName}` : ''}
                    </p>
                </header>
                <form onSubmit={submit} className="space-y-6 rounded-xl border p-5">
                    <label className="flex items-start gap-3 rounded-md border p-3 text-sm">
                        <input
                            type="checkbox"
                            checked={form.data.share_socials}
                            onChange={(event) => form.setData('share_socials', event.target.checked)}
                            className="mt-1"
                        />
                        <span>
                            <b>Compartir mis redes</b>
                            <span className="block text-muted-foreground">Si activas esta opción, aparecerán en la vista de redes del clan.</span>
                        </span>
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {networks.map((network) => {
                            const meta = LABELS[network] ?? { label: network, placeholder: 'Usuario o enlace' };
                            return (
                                <label key={network} className="grid gap-2 text-sm">
                                    {meta.label}
                                    <input
                                        className="h-9 rounded-md border bg-background px-3"
                                        value={form.data.socials[network] ?? ''}
                                        maxLength={160}
                                        placeholder={meta.placeholder}
                                        onChange={(event) => form.setData('socials', { ...form.data.socials, [network]: event.target.value })}
                                    />
                                    {form.errors[`socials.${network}`] && <span className="text-destructive">{form.errors[`socials.${network}`]}</span>}
                                </label>
                            );
                        })}
                    </div>
                    <button className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60" disabled={form.processing}>
                        Guardar mis redes
                    </button>
                </form>
            </main>
        </>
    );
}
