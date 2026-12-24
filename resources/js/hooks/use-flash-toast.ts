import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import type { FlashToast } from '@/types/ui';

type FlashMessages = { toast?: FlashToast; success?: unknown; status?: unknown } | undefined;

export function useFlashToast(): void {
    useEffect(() => {
        let lastMessage = '';
        let lastShownAt = 0;
        const show = (flash: FlashMessages) => {
            const data = flash?.toast;
            const message = data?.message ?? (typeof flash?.success === 'string' ? flash.success : flash?.status);
            if (typeof message !== 'string' || !message.trim()) return;
            const now = Date.now();
            if (message === lastMessage && now - lastShownAt < 1200) return;
            lastMessage = message;
            lastShownAt = now;
            toast[data?.type ?? 'success'](message, { id: message });
        };

        const offSuccess = router.on('success', (event) => {
            show(event.detail.page.props.flash as FlashMessages);
        });
        const offNavigate = router.on('navigate', (event) => {
            show(event.detail.page.props.flash as FlashMessages);
        });
        const offFlash = router.on('flash', (event) => {
            show(event.detail.flash as FlashMessages);
        });
        return () => { offSuccess(); offNavigate(); offFlash(); };
    }, []);
}
