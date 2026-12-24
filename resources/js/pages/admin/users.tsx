import { Head, router, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

type UserRow = { id: number; username: string; email: string | null; role: string; is_active: boolean; player_id: string | null };
type Player = { id: string; name: string; game_name: string | null; user_id: number | null };
type Roster = { id: string; name: string };
type Invite = { id: number; role: string; roster: string | null; max_uses: number; used_count: number; expires_at: string | null; revoked: boolean };
type Can = { manage: boolean; invite: boolean; permissions: boolean };
type PermissionGroup = { group: string; items: { key: string; label: string }[] };
type Props = { can: Can; permissionCatalog?: PermissionGroup[]; managerPermissions?: Record<string, boolean>; playerPermissionCatalog?: PermissionGroup[]; playerPermissions?: Record<string, boolean>; users: UserRow[]; players: Player[]; rosters: Roster[]; invitations: Invite[] };

const defaultPlayerCatalog: PermissionGroup[] = [{ group: 'Pestañas del panel', items: [
    { key: 'tab.dash', label: 'Dashboard' },
    { key: 'tab.asist', label: 'Asistencia y grupos' },
    { key: 'tab.redes', label: 'Redes' },
] }];
const defaultPlayerPermissions = { 'tab.dash': true, 'tab.asist': false, 'tab.redes': true };

const box = 'rounded-md border border-input bg-background p-2 text-foreground';
const label = (p: Player) => p.game_name ?? p.name;

export default function Users({ can, permissionCatalog = [], managerPermissions = {}, playerPermissionCatalog = defaultPlayerCatalog, playerPermissions = defaultPlayerPermissions, users, players, rosters, invitations }: Props) {
    const flash = (usePage().props as { flash?: { invite_url?: string } }).flash;
    const create = useForm({ username: '', email: '', password: '', role: 'player', player_id: '' });
    const invite = useForm({ role: 'player', roster_id: '', max_uses: 1, expires_days: 7 });
    const [permissionRole, setPermissionRole] = useState<'manager' | 'player'>('manager');
    const perms = useForm<{ role: 'manager' | 'player'; permissions: Record<string, boolean> }>({ role: 'manager', permissions: { ...managerPermissions } });
    const savePermissions = (e: FormEvent) => { e.preventDefault(); perms.put('/admin/permissions', { preserveScroll: true }); };
    const changePermissionRole = (role: 'manager' | 'player') => {
        setPermissionRole(role);
        perms.setData({ role, permissions: { ...(role === 'manager' ? managerPermissions : playerPermissions) } });
    };
    const activePermissionCatalog = (permissionRole === 'manager' ? permissionCatalog : playerPermissionCatalog) ?? [];
    const patch = (id: number, data: Record<string, string | boolean | null>) => router.patch(`/admin/users/${id}`, data, { preserveScroll: true });
    const free = players.filter((p) => p.user_id === null);
    const [revokeInvite, setRevokeInvite] = useState<Invite | null>(null);
    const [roleFilter, setRoleFilter] = useState('all');
    const roleOrder = ['admin', 'manager', 'player'];
    const roleLabels: Record<string, string> = { admin: 'Administradores', manager: 'Managers', player: 'Jugadores' };
    const groupedUsers = roleOrder
        .filter((role) => roleFilter === 'all' || role === roleFilter)
        .map((role) => ({ role, rows: users.filter((user) => user.role === role) }))
        .filter((group) => group.rows.length > 0);

    const submit = (e: FormEvent) => { e.preventDefault(); create.post('/admin/users', { onSuccess: () => create.reset() }); };
    const makeInvite = (e: FormEvent) => { e.preventDefault(); invite.post('/admin/invitations'); };

    return (
        <>
            <Head title="Usuarios y accesos" />
            <main className="w-full max-w-none space-y-6 p-3">
                <header className="flex justify-between">
                    <div>
                        <h1 className="text-xl font-bold">Usuarios y accesos</h1>
                            <p className="text-sm text-muted-foreground">Cuentas del clan, jugadores vinculados e invitaciones.</p>
                    </div>
                </header>

                {can.permissions && (
                    <section className="rounded-xl border bg-card p-5">
                        <div className="flex flex-wrap items-center gap-3"><h2 className="text-lg font-semibold">Permisos del rol</h2><select className={box} value={permissionRole} onChange={(event) => changePermissionRole(event.target.value as 'manager' | 'player')} aria-label="Rol para configurar permisos"><option value="manager">Manager</option><option value="player">Jugador</option></select></div>
                        <p className="mb-3 text-sm text-muted-foreground">{permissionRole === 'manager' ? 'Elige qué puede ver y hacer cualquier cuenta Manager. Configuración y la importación de datos antiguos siguen siendo solo del administrador.' : 'Elige qué pestañas estarán disponibles para todas las cuentas Jugador.'}</p>
                        <form onSubmit={savePermissions} className="space-y-4">
                            <div className="grid gap-4 md:grid-cols-3">
                                {activePermissionCatalog.map((g) => (
                                    <fieldset key={g.group} className="space-y-2 rounded border p-3">
                                        <legend className="px-1 text-sm font-semibold">{g.group}</legend>
                                        {g.items.map((it) => (
                                            <label key={it.key} className="flex items-start gap-2 text-sm">
                                                <input
                                                    type="checkbox"
                                                    className="mt-1"
                                                    checked={perms.data.permissions[it.key] ?? false}
                                                    onChange={(e) => perms.setData('permissions', { ...perms.data.permissions, [it.key]: e.target.checked })}
                                                />
                                                <span>{it.label}</span>
                                            </label>
                                        ))}
                                    </fieldset>
                                ))}
                            </div>
                            {permissionRole === 'manager' && <p className="text-xs text-muted-foreground">Quien pueda crear y editar usuarios puede asignar cualquier rol, incluido Administrador.</p>}
                            <button className="rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60" disabled={perms.processing}>Guardar permisos</button>
                        </form>
                    </section>
                )}

                {can.manage && (
                <section className="rounded-xl border bg-card p-5">
                    <h2 className="mb-3 text-lg font-semibold">Crear usuario</h2>
                    <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
                        <input className={box} placeholder="Usuario de acceso" autoCapitalize="none" value={create.data.username} onChange={(e) => create.setData('username', e.target.value)} required />
                        <input className={box} type="email" placeholder="Correo (opcional)" value={create.data.email} onChange={(e) => create.setData('email', e.target.value)} />
                        <input className={box} type="password" placeholder="Contraseña (10+)" value={create.data.password} onChange={(e) => create.setData('password', e.target.value)} required minLength={10} />
                        <select className={box} value={create.data.role} onChange={(e) => create.setData('role', e.target.value)}>
                            <option value="player">Jugador</option><option value="manager">Manager</option><option value="admin">Admin</option>
                        </select>
                        {create.data.role === 'player' && (
                            <>
                                <select className={box} value={create.data.player_id} onChange={(e) => create.setData('player_id', e.target.value)}>
                                    <option value="">Seleccionar jugador existente</option>
                                    {free.map((p) => <option key={p.id} value={p.id}>Vincular: {label(p)}</option>)}
                                </select>
                            </>
                        )}
                        <button className="w-full rounded-md bg-primary p-2 text-primary-foreground">Crear cuenta</button>
                    </form>
                    {Object.values(create.errors).map((e, i) => <p key={i} className="text-sm text-red-600">{e}</p>)}
                </section>
                )}

                {can.invite && (
                <section className="rounded-xl border bg-card p-5">
                    <h2 className="mb-3 text-lg font-semibold">Crear enlace de invitación</h2>
                    <form onSubmit={makeInvite} className="flex flex-wrap items-end gap-3">
                        <label>Rol
                            <select className={`ml-2 ${box}`} value={invite.data.role} onChange={(e) => invite.setData('role', e.target.value)}>
                                <option value="player">Jugador</option>
                            </select>
                        </label>
                        {invite.data.role === 'player' && (
                            <label>Roster
                                <select className={`ml-2 ${box}`} value={invite.data.roster_id} onChange={(e) => invite.setData('roster_id', e.target.value)}>
                                    <option value="">Sin asignar</option>
                                    {rosters.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                                </select>
                            </label>
                        )}
                        <label>Usos<input className={`ml-2 w-20 ${box}`} type="number" min="1" max="500" value={invite.data.max_uses} onChange={(e) => invite.setData('max_uses', +e.target.value)} /></label>
                        <label>Vence en días<input className={`ml-2 w-20 ${box}`} type="number" min="1" max="90" value={invite.data.expires_days} onChange={(e) => invite.setData('expires_days', +e.target.value)} /></label>
                        <button className="rounded bg-primary px-4 py-2 text-primary-foreground">Generar enlace</button>
                    </form>
                    {flash?.invite_url && (
                        <div className="mt-4 rounded-lg border bg-muted/40 p-4">
                            <p className="font-semibold">Enlace generado</p>
                            <p className="mt-2 break-all text-sm">{flash.invite_url}</p>
                            <button type="button" className="mt-3 rounded-md bg-primary px-3 py-2 text-primary-foreground" onClick={() => navigator.clipboard.writeText(flash.invite_url!)}>Copiar enlace</button>
                        </div>
                    )}
                </section>
                )}

                <section className="rounded-xl border bg-card p-5">
                    <h2 className="mb-3 text-lg font-semibold">Usuarios registrados</h2>
                    <label className="mb-3 flex w-fit items-center gap-2 text-sm">Filtrar por rol
                        <select className={box} value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}><option value="all">Todos los roles</option>{roleOrder.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select>
                    </label>
                    {groupedUsers.map(({ role, rows }) => <div key={role} className="my-3 w-full overflow-x-auto rounded-[10px] border bg-card">
                        <h3 className="border-b bg-muted/40 px-3 py-2 text-sm font-semibold">{roleLabels[role]} <span className="font-normal text-muted-foreground">· {rows.length}</span></h3>
                        <table className="w-full min-w-[760px] text-left text-sm">
                            <thead className="bg-muted/60 text-foreground"><tr><th>Usuario de acceso</th><th>Rol</th><th>Jugador vinculado</th><th>Estado</th></tr></thead>
                            <tbody>{rows.map((u) => (
                                <tr className="border-t" key={u.id}>
                                    <td className="p-2">{u.username}</td>
                                    <td><select className="rounded border p-1" disabled={!can.manage} value={u.role} onChange={(e) => patch(u.id, { role: e.target.value })}><option value="admin">Admin</option><option value="manager">Manager</option><option value="player">Jugador</option></select></td>
                                    <td><select className="rounded border p-1" disabled={!can.manage} value={u.player_id ?? ''} onChange={(e) => patch(u.id, { player_id: e.target.value || null })}><option value="">—</option>{players.filter((p) => p.user_id === null || p.id === u.player_id).map((p) => <option key={p.id} value={p.id}>{label(p)}{p.game_name ? ` · ${p.name}` : ''}</option>)}</select></td>
                                    <td><button className="rounded border px-2 py-1 disabled:opacity-50" disabled={!can.manage} onClick={() => patch(u.id, { is_active: !u.is_active })}>{u.is_active ? 'Desactivar' : 'Activar'}</button></td>
                                </tr>
                            ))}</tbody>
                        </table>
                    </div>)}
                    {groupedUsers.length === 0 && <p className="text-sm text-muted-foreground">No hay usuarios con ese rol.</p>}
                </section>

                {can.invite && (
                <section className="rounded-xl border bg-card p-5">
                    <h2 className="mb-3 text-lg font-semibold">Invitaciones</h2>
                    <div className="my-3 w-full overflow-x-auto rounded-[10px] border bg-card"><table className="w-full min-w-[760px] text-left text-sm">
                        <thead className="bg-muted/60 text-foreground"><tr><th>Rol</th><th>Roster</th><th>Usos</th><th>Vencimiento</th><th>Estado</th><th></th></tr></thead>
                        <tbody>
                            {invitations.map((i) => (
                                <tr className="border-t" key={i.id}>
                                    <td className="p-2">{i.role}</td><td>{i.roster ?? '—'}</td><td>{i.used_count}/{i.max_uses}</td><td>{i.expires_at ?? '—'}</td>
                                    <td>{i.revoked ? 'Revocada' : i.used_count >= i.max_uses ? 'Agotada' : 'Activa'}</td>
                                    <td>{!i.revoked && <button className="rounded border px-2 py-1" onClick={() => setRevokeInvite(i)}>Revocar</button>}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table></div>
                </section>
                )}
            </main>
            <Dialog open={revokeInvite !== null} onOpenChange={(open) => !open && setRevokeInvite(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Revocar invitación</DialogTitle>
                        <DialogDescription>El enlace dejará de servir y nadie podrá registrarse con él. ¿Deseas continuar?</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button type="button" variant="secondary" onClick={() => setRevokeInvite(null)}>Cancelar</Button>
                        <Button type="button" variant="destructive" onClick={() => {
                            if (!revokeInvite) return;
                            router.delete(`/admin/invitations/${revokeInvite.id}`, { preserveScroll: true, onSuccess: () => setRevokeInvite(null) });
                        }}>Revocar</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
