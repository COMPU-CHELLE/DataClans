import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type AlertState = { title: string; messages: string[] } | null;

export default function GlobalFeedback() {
    const [alert, setAlert] = useState<AlertState>(null);

    useEffect(() => {
        const onFrameFeedback = (event: MessageEvent) => {
            if (event.origin !== window.location.origin || event.data?.type !== 'mythic:feedback' || typeof event.data.message !== 'string') return;
            if (event.data.variant === 'error') {
                setAlert({ title: 'No se pudo completar la acción', messages: [event.data.message] });
            } else {
                toast.success(event.data.message, { id: event.data.message });
            }
        };
        window.addEventListener('message', onFrameFeedback);
        const offValidation = router.on('error', (event) => {
            const errors = Object.values(event.detail.errors).flatMap((value) => Array.isArray(value) ? value : [value]).filter((value): value is string => typeof value === 'string');
            if (errors.length) setAlert({ title: 'No se pudo completar la acción', messages: [...new Set(errors)] });
        });
        const offHttp = router.on('httpException', (event) => {
            const status = event.detail.response.status;
            setAlert({ title: 'Ocurrió un error', messages: [`El servidor respondió con el código ${status}. Intenta nuevamente.`] });
        });
        const offNetwork = router.on('networkError', () => {
            setAlert({ title: 'Error de conexión', messages: ['No fue posible comunicarse con el servidor. Revisa tu conexión e inténtalo de nuevo.'] });
        });
        return () => { window.removeEventListener('message', onFrameFeedback); offValidation(); offHttp(); offNetwork(); };
    }, []);

    return <Dialog open={alert !== null} onOpenChange={(open) => !open && setAlert(null)}>
        <DialogContent>
            <DialogHeader>
                <div className="mx-auto grid size-11 place-items-center rounded-full bg-destructive/10 text-destructive sm:mx-0"><AlertTriangle className="size-5" /></div>
                <DialogTitle>{alert?.title ?? 'Ocurrió un error'}</DialogTitle>
                <DialogDescription className="space-y-2 text-left">
                    {alert?.messages.map((message, index) => <span className="block" key={`${index}-${message}`}>{message}</span>)}
                </DialogDescription>
            </DialogHeader>
            <DialogFooter><Button onClick={() => setAlert(null)}>Entendido</Button></DialogFooter>
        </DialogContent>
    </Dialog>;
}
