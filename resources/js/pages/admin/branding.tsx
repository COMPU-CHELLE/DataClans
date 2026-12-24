import { Head, useForm } from '@inertiajs/react';
import type { ChangeEvent, FormEvent } from 'react';
import { toast } from 'sonner';

type Branding = { clan_name: string; slogan: string; tag: string; logo_data: string | null; primary_color: string; accent_color: string; manual_colors: boolean };
const defaults = { clan_name: 'Mythic Shadows', slogan: '', tag: 'мѕ・', logo_data: null as string | null, primary_color: '#7c3aed', accent_color: '#06b6d4', manual_colors: false };

function palette(dataUrl: string): Promise<[string, string] | null> {
    return new Promise((resolve) => {
        const image = new Image(); image.onload = () => {
            const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 64;
            const context = canvas.getContext('2d'); if (!context) return resolve(null);
            context.drawImage(image, 0, 0, 64, 64); const pixels = context.getImageData(0, 0, 64, 64).data;
            const buckets = new Map<string, number>();
            for (let i = 0; i < pixels.length; i += 4) {
                if (pixels[i + 3] < 120) continue;
                const r = Math.round(pixels[i] / 32) * 32, g = Math.round(pixels[i + 1] / 32) * 32, b = Math.round(pixels[i + 2] / 32) * 32;
                const max = Math.max(r, g, b), min = Math.min(r, g, b); if (max - min < 28 || max < 45 || min > 225) continue;
                const key = [r, g, b].map((value) => Math.min(value, 255).toString(16).padStart(2, '0')).join(''); buckets.set(key, (buckets.get(key) ?? 0) + 1);
            }
            const colors = [...buckets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([color]) => `#${color}`);
            resolve(colors.length ? [colors[0], colors[1] ?? colors[0]] : null);
        }; image.onerror = () => resolve(null); image.src = dataUrl;
    });
}

export default function Branding({ branding }: { branding: Branding }) {
    const form = useForm({ ...defaults, ...branding });
    const upload = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]; if (!file) return;
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { event.target.value = ''; return; }
        if (file.size > 1_400_000) { event.target.value = ''; return; }
        const reader = new FileReader(); reader.onload = async () => {
            const data = String(reader.result); form.setData('logo_data', data);
            const colors = form.data.manual_colors ? null : await palette(data); if (colors) { form.setData('primary_color', colors[0]); form.setData('accent_color', colors[1]); }
        }; reader.readAsDataURL(file);
    };
    const submit = (event: FormEvent) => { event.preventDefault(); form.put('/admin/branding', { preserveScroll: true, onSuccess: () => toast.success('Identidad del clan actualizada.', { id: 'Identidad del clan actualizada.' }) }); };
    return <><Head title="Identidad del clan" /><main className="w-full max-w-none space-y-4 p-3">
        <header><h1 className="text-xl font-bold">Identidad del clan</h1><p className="text-sm text-muted-foreground">Logo, nombre, slogan y colores de la interfaz.</p></header>
        <form className="space-y-5 rounded-[10px] border bg-card p-5" onSubmit={submit}>
            <div className="grid items-stretch gap-6 lg:grid-cols-[minmax(220px,0.9fr)_minmax(320px,1.2fr)_minmax(280px,0.9fr)]">
                <section className="flex h-full flex-col gap-3">
                    <h2 className="text-sm font-semibold">Logo</h2>
                    <label className="grid gap-2 text-sm font-medium">Seleccionar logo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} /></label>
                    <p className="text-xs text-muted-foreground">PNG, JPG o WebP; máximo 1.4 MB.</p>
                    <div className="flex min-h-64 flex-1 items-center justify-center overflow-hidden rounded-lg border bg-muted/20 p-3">
                        {form.data.logo_data ? <img src={form.data.logo_data} alt="Vista previa del logo del clan" className="h-full max-h-96 w-full object-contain" /> : <span className="text-sm text-muted-foreground">Vista previa del logo</span>}
                    </div>
                </section>
                <section className="grid content-start gap-4">
                    <h2 className="text-sm font-semibold">Datos del clan</h2>
                    <label className="grid content-start gap-2 text-sm font-medium">Nombre del clan<input className="w-full rounded-md border border-input bg-background p-2 font-normal" maxLength={120} value={form.data.clan_name} onChange={(e) => form.setData('clan_name', e.target.value)} /></label>
                    <label className="grid content-start gap-2 text-sm font-medium">Slogan<input className="w-full rounded-md border border-input bg-background p-2 font-normal" maxLength={180} value={form.data.slogan} onChange={(e) => form.setData('slogan', e.target.value)} placeholder="Frase corta del clan" /></label>
                    <label className="grid content-start gap-2 text-sm font-medium">Tag del clan<input className="w-full rounded-md border border-input bg-background p-2 font-normal" maxLength={40} value={form.data.tag} onChange={(e) => form.setData('tag', e.target.value)} placeholder="мѕ・" /></label>
                    <p className="text-xs text-muted-foreground">Se agrega automáticamente al nick al registrarse. Ejemplo: <strong>{form.data.tag || 'мѕ・'}CØÐƑAB</strong></p>
                </section>
                <section className="grid content-start gap-3">
                    <h2 className="text-sm font-semibold">Colores</h2>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.data.manual_colors} onChange={async (e) => {
                        const manual = e.target.checked; form.setData('manual_colors', manual);
                        if (!manual && form.data.logo_data) { const colors = await palette(form.data.logo_data); if (colors) { form.setData('primary_color', colors[0]); form.setData('accent_color', colors[1]); } }
                    }} /> Usar colores manualmente</label>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                        {(['primary_color', 'accent_color'] as const).map((key) => <label key={key} className="flex items-center gap-3 text-sm">{key === 'primary_color' ? 'Principal' : 'Acento'}<input type="color" disabled={!form.data.manual_colors} value={form.data[key]} onChange={(e) => form.setData(key, e.target.value)} /><code>{form.data[key]}</code></label>)}
                    </div>
                    <p className="text-xs text-muted-foreground">{form.data.manual_colors ? "Los colores manuales se aplican a la interfaz." : "Los colores se toman del logo automáticamente; activa la casilla para cambiarlos manualmente."}</p>
                </section>
            </div>
            <button className="rounded px-4 py-2 text-white disabled:opacity-60" style={{ backgroundColor: form.data.primary_color }} disabled={form.processing}>Guardar</button>
        </form>
    </main></>;
}
