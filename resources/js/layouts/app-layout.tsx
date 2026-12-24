import MythicNav from '@/components/mythic-nav';
import type { BreadcrumbItem } from '@/types';

// Barra de navegación única de Mythic Shadows para todas las pantallas con sesión.
export default function AppLayout({
    children,
}: {
    breadcrumbs?: BreadcrumbItem[];
    children: React.ReactNode;
}) {
    return (
        <div className="flex min-h-dvh flex-col bg-background text-foreground">
            <MythicNav />
            <div className="flex-1">{children}</div>
        </div>
    );
}
