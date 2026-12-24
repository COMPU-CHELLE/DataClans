import { Head } from '@inertiajs/react';
import { useMemo, useState } from 'react';

type Player = {
    id: string;
    name: string;
    game_name: string | null;
    roster_id: string | null;
    roster_name: string | null;
    networks: Record<string, string>;
};

type Roster = { id: string; name: string };
type Props = { players: Player[]; rosters: Roster[] };

const NETWORKS = [
    'tiktok', 'facebook', 'instagram', 'youtube', 'kick', 'gosh', 'twitch', 'discord', 'x',
] as const;

const LABELS: Record<string, string> = {
    instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube',
    twitch: 'Twitch', kick: 'Kick', gosh: 'Gosh', discord: 'Discord', x: 'X',
};

const URLS: Record<string, string> = {
    instagram: 'https://instagram.com/', tiktok: 'https://tiktok.com/@', facebook: 'https://facebook.com/',
    youtube: 'https://youtube.com/@', twitch: 'https://twitch.tv/', kick: 'https://kick.com/',
    gosh: 'https://gosh.com/', x: 'https://x.com/',
};

function networkHref(network: string, value: string): string | null {
    if (/^https?:\/\//i.test(value)) return value;
    return URLS[network] ? URLS[network] + encodeURIComponent(value.replace(/^@/, '')) : null;
}

export default function PlayerNetworks({ players, rosters }: Props) {
    const [selectedRoster, setSelectedRoster] = useState('');
    const networks = [...NETWORKS, ...Array.from(new Set(players.flatMap((player) => Object.keys(player.networks))))
        .filter((network) => !NETWORKS.includes(network as (typeof NETWORKS)[number]))];
    const visiblePlayers = useMemo(
        () => selectedRoster ? players.filter((player) => player.roster_id === selectedRoster) : players,
        [players, selectedRoster],
    );

    return (
        <>
            <Head title="Redes de jugadores" />
            <main className="w-full max-w-none space-y-6 p-3">
                <header className="space-y-1">
                    <h1 className="text-xl font-bold">Redes de jugadores</h1>
                    <p className="text-sm text-muted-foreground">Perfiles que eligieron compartir sus redes con el clan.</p>
                </header>

                <div className="flex flex-wrap items-end gap-3">
                    <label className="grid gap-1 text-sm font-medium" htmlFor="networks-roster-filter">
                        Roster
                        <select id="networks-roster-filter" className="min-w-56 rounded-md border border-input bg-background px-2 py-1 font-normal text-foreground" value={selectedRoster} onChange={(event) => setSelectedRoster(event.target.value)}>
                            <option value="">Todos los rosters</option>
                            {rosters.map((roster) => <option key={roster.id} value={roster.id}>{roster.name}</option>)}
                        </select>
                    </label>
                    <span className="pb-2 text-sm text-muted-foreground">{visiblePlayers.length} jugadores</span>
                </div>

                {visiblePlayers.length === 0 ? (
                    <p className="w-full rounded-xl border bg-card p-6 text-sm text-muted-foreground">
                        {selectedRoster ? 'Este roster todavía no tiene redes compartidas.' : 'Todavía no hay jugadores con redes compartidas.'}
                    </p>
                ) : (
                    <div className="my-3 w-full overflow-x-auto rounded-[10px] border bg-card">
                        <table className="w-full min-w-[1200px] table-fixed text-left text-sm">
                            <thead className="bg-muted text-foreground">
                                <tr>
                                    <th scope="col" className="w-48 border-r font-semibold">Jugador · nick del juego</th>
                                    {networks.map((network) => (
                                        <th key={network} scope="col" className="border-r text-center font-semibold last:border-r-0">
                                            {LABELS[network] ?? network}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {visiblePlayers.map((player) => (
                                    <tr key={player.id} className="border-t">
                                        <th scope="row" className="border-r text-left align-middle font-medium">
                                            <span className="block break-words">{player.name}</span>
                                            {player.game_name && <span className="mt-1 block break-words text-xs font-normal text-muted-foreground">{player.game_name}</span>}
                                            {player.roster_name && <span className="mt-1 block break-words text-xs font-normal text-muted-foreground">{player.roster_name}</span>}
                                        </th>
                                        {networks.map((network) => {
                                            const value = player.networks[network];
                                            const href = value ? networkHref(network, value) : null;

                                            return (
                                                <td key={network} className="border-r text-center align-middle last:border-r-0">
                                                    {value ? href ? (
                                                        <a className="break-all font-medium text-foreground underline decoration-primary/50 underline-offset-4 hover:decoration-primary" href={href} target="_blank" rel="noreferrer">{value}</a>
                                                    ) : <span className="break-all">{value}</span> : <span className="text-muted-foreground">—</span>}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </main>
        </>
    );
}
