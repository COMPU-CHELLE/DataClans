export type HelpRole = 'admin' | 'manager' | 'player';
export type HelpPermissionMap = Record<string, boolean | undefined>;
export type HelpSection = {
    id: string;
    label: string;
    title: string;
    summary: string;
    roles: HelpRole[];
    tab?: string;
    permission?: string;
    linkedPlayer?: boolean;
    details: Partial<Record<HelpRole, string[]>>;
};

const sections: HelpSection[] = [
    {
        id: 'manual-inicio', label: 'Inicio', title: 'Inicio rápido', roles: ['admin', 'manager', 'player'],
        summary: 'La barra superior solo muestra las áreas disponibles para tu rol. Usa el signo de ayuda para volver a esta guía.',
        details: {
            admin: ['Administra rosters, jugadores y usuarios antes de iniciar las capturas.'],
            manager: ['Consulta el Dashboard y abre la hoja del roster que vas a gestionar. Las acciones de edición dependen de los permisos asignados por administración.'],
            player: ['Consulta tu rendimiento, reporta tus kills en Asistencia y mantén actualizado tu perfil.'],
        },
    },
    {
        id: 'manual-dashboard', label: 'Dashboard', title: 'Dashboard', roles: ['admin', 'manager', 'player'], tab: 'dash',
        summary: 'El Dashboard cambia según el rol: muestra datos globales a administración y managers, y datos personales al jugador.',
        details: {
            admin: ['Alterna entre el resumen global y Mi rendimiento. Filtra por año, mes, semana, roster y jugador para consultar indicadores, rankings, gráficos y capturas por sala.'],
            manager: ['Usa los filtros para revisar el rendimiento global o individual. Los resultados incluyen las capturas actuales y el histórico disponible.'],
            player: ['Consulta kills, puntos, partidas, tops y datos propios. Cambia el período para ver el mes actual, otros meses o el acumulado histórico. La tabla inferior muestra el detalle diario por sala.'],
        },
    },
    {
        id: 'manual-asistencia', label: 'Asistencia', title: 'Asistencia y reporte de kills', roles: ['admin', 'manager', 'player'], tab: 'asist',
        summary: 'Esta vista sirve para organizar disponibilidad y revisar reportes de kills. Las acciones cambian según el rol.',
        details: {
            player: ['Elige la fecha de la partida y escribe tus kills en cada hora y sala. Si jugaste como apoyo, marca Apoyo en esa sala y selecciona el roster que recibió el apoyo; cada sala se asigna por separado.', 'Registra el día una vez. Si necesitas corregir un reporte pendiente, usa Editar día en la lista y guarda la edición. Los reportes ya revisados quedan bloqueados para el jugador.', 'En la sección de disponibilidad, marca las horas en que puedes jugar y el roster correspondiente. Revisa el resumen antes de enviarlo.'],
            manager: ['Filtra la disponibilidad por roster y hora; puedes generar listas para compartir por WhatsApp. Revisa los reportes pendientes y confirma el día con las kills oficiales. Al confirmar, el sistema pasa las capturas a la hoja del roster, incluyendo los apoyos en el roster elegido por hora y sala.', 'El enlace de votación se puede compartir con los jugadores para que indiquen su disponibilidad. El enlace abre a las 6:00 a. m. y cierra una hora antes de la primera sala, según la hora de Ciudad de México.'],
            admin: ['Filtra la disponibilidad por roster y hora; puedes generar listas para compartir por WhatsApp. Revisa y confirma los reportes pendientes con las kills oficiales. Al confirmar, los datos pasan a la hoja del roster y cada apoyo se registra en el roster destino de su sala.', 'Puedes generar el enlace diario de votación para que los jugadores indiquen su disponibilidad. La votación abre a las 6:00 a. m. y cierra una hora antes de la primera sala, hora de Ciudad de México.'],
        },
    },
    {
        id: 'manual-rosters', label: 'Rosters', title: 'Rosters', roles: ['admin', 'manager'], tab: 'ros',
        summary: 'Cada roster reúne sus jugadores activos y da acceso a su hoja de datos.',
        details: {
            admin: ['Abre Hoja de datos para revisar el mes en captura o el archivo histórico. Puedes crear, renombrar y eliminar rosters, y asignarles un color.', 'Al eliminar un roster también se borran sus capturas actuales y sus jugadores quedan sin roster. Revisa sus datos antes de confirmar.'],
            manager: ['Abre Hoja de datos para consultar o registrar capturas según tus permisos. Los controles para administrar rosters solo aparecen cuando tu cuenta tiene permiso de edición.'],
        },
    },
    {
        id: 'manual-hoja', label: 'Hoja de datos', title: 'Hoja de datos y capturas', roles: ['admin', 'manager'], tab: 'ros',
        summary: 'La hoja organiza por roster, año, mes, semana, día, hora y sala.',
        details: {
            admin: ['Selecciona roster, año, mes y semana. En el período actual, abre un día y registra kills por jugador y el puesto de la sala; los puntos se calculan con la configuración del clan.', 'El resumen del mes y de la semana, las estadísticas de jugadores y las estadísticas por horario se actualizan mientras digitas. Guarda las capturas al terminar.', 'Los meses archivados se consultan en modo de solo lectura. Si el mes se reabre, administración puede guardar correcciones históricas y volver a cerrarlo.'],
            manager: ['Selecciona roster, período y día; registra kills y puestos en las salas activas y guarda los cambios. Los resúmenes del mes, semana, jugador y horario se actualizan al digitar.', 'Los cierres archivados son de consulta. La edición de capturas actuales depende del permiso state.edit; solo administración puede reabrir un mes archivado.'],
        },
    },
    {
        id: 'manual-jugadores', label: 'Jugadores', title: 'Jugadores', roles: ['admin', 'manager'], tab: 'jug',
        summary: 'La ficha del jugador conecta la identidad de juego con su roster y sus estadísticas.',
        details: {
            admin: ['Agrega jugadores con nombre real, nick, UID, WhatsApp y roster. Puedes editar sus datos, activar o desactivar la ficha, buscar por nombre, nick o UID y eliminar registros.', 'El nombre de la cuenta del sistema es distinto del nick del juego. Para iniciar sesión como jugador, una cuenta debe quedar vinculada a una ficha.'],
            manager: ['Busca y filtra jugadores por roster. Si tienes permiso de edición, puedes administrar fichas; de lo contrario, la lista es de consulta.'],
        },
    },
    {
        id: 'manual-cierre', label: 'Cierre de mes', title: 'Cierre de mes', roles: ['admin', 'manager'], tab: 'cie',
        summary: 'El cierre archiva las capturas del período y prepara el siguiente mes.',
        details: {
            admin: ['Revisa el resumen a archivar y confirma el cierre. Las estadísticas se guardan en el Histórico, se limpian las capturas activas y el mes de captura avanza.', 'Antes de cerrar, verifica que las hojas de todos los rosters estén completas. El cierre afecta el período de captura para todo el sistema.'],
            manager: ['Verifica el resumen y confirma el cierre si tu cuenta tiene permiso state.edit. El cierre archiva el período, limpia las capturas activas y avanza el mes para todo el sistema.'],
        },
    },
    {
        id: 'manual-historico', label: 'Histórico', title: 'Histórico', roles: ['admin', 'manager'], tab: 'hist',
        summary: 'El Histórico consulta los cierres archivados y presenta totales compactos para evitar tablas extensas.',
        details: {
            admin: ['Filtra por año, mes y roster. Con Mes: Todos, las tablas acumulan los meses que cumplen los demás filtros; al seleccionar un mes, muestran el total de ese mes.', 'La tabla de roster resume partidas, kills, tops y puntos. La de jugador resume kills, partidas, tops, puntos y si tuvo participación de apoyo.', 'Pulsa el ojo para abrir el desglose por mes, semana, día y hora/sala. Los números de semana de los resúmenes se calculan dentro del mes calendario.'],
            manager: ['Filtra por año, mes y roster. Mes: Todos acumula el período filtrado; al seleccionar un mes, ves el total de ese mes.', 'El ojo abre el detalle del jugador por mes, semana, día y hora/sala. Los cierres se consultan desde el archivo.'],
        },
    },
    {
        id: 'manual-banners', label: 'Banners', title: 'Banners y rankings', roles: ['admin', 'manager'], tab: 'ban',
        summary: 'Crea imágenes de rankings a partir de las capturas actuales y archivadas.',
        details: {
            admin: ['Elige tipo de banner, año y período. Los rankings pueden consultar mes, semana o día; el Top Killers puede filtrar por mes o semana.', 'Revisa la vista previa y guarda o descarga el banner. Puedes ajustar textos, colores y plantilla si están habilitados. Las imágenes subidas como plantilla se conservan en este navegador.'],
            manager: ['Selecciona el período y revisa la vista previa de los rankings. Puedes editar o guardar banners si tienes el permiso banners.edit.'],
        },
    },
    {
        id: 'manual-config', label: 'Configuración', title: 'Configuración del juego', roles: ['admin'], tab: 'cfg',
        summary: 'Define el período de captura, las salas activas y el sistema de puntuación.',
        details: { admin: ['Elige año y mes de captura, activa los horarios disponibles y configura puntos por kill para cada sala y puntos por puesto.', 'Cambiar el mes de captura no mueve ni archiva datos. Para terminar un período usa Cierre de mes. Deja al menos un horario activo.'] },
    },
    {
        id: 'manual-usuarios', label: 'Usuarios', title: 'Usuarios, invitaciones y permisos', roles: ['admin', 'manager'], permission: 'users.view',
        summary: 'La administración de cuentas controla quién entra y qué puede hacer dentro del sistema.',
        details: {
            admin: ['Crea cuentas directamente o genera invitaciones de un solo uso con rol, jugador asociado (si es jugador) y vencimiento. Copia el enlace cuando se crea; se muestra una sola vez.', 'Cambia rol, jugador vinculado o estado de una cuenta; cancela invitaciones pendientes. En Permisos del rol Manager, controla las vistas y acciones que tienen disponibles.', 'Conserva al menos una cuenta administradora activa. Para un jugador, crea primero la ficha y luego vincula la cuenta.'],
            manager: ['Si administración te habilitó Usuarios, consulta las cuentas y usa las acciones que estén disponibles para tu permiso users.view. Los permisos y roles los controla administración.'],
        },
    },
    {
        id: 'manual-clan', label: 'Clan', title: 'Identidad del clan', roles: ['admin'],
        summary: 'Personaliza la identidad que aparece en el encabezado y en las pantallas del clan.',
        details: { admin: ['En Clan, actualiza el nombre, lema, logo y colores principales. Revisa la vista previa y guarda los cambios para que la nueva identidad se aplique al sistema.'] },
    },
    {
        id: 'manual-redes', label: 'Redes', title: 'Redes y perfiles', roles: ['admin', 'manager', 'player'],
        summary: 'La sección Redes muestra los perfiles que los jugadores decidieron compartir.',
        details: {
            admin: ['Consulta los perfiles compartidos y filtra por roster. Cada jugador controla qué redes hace visibles desde sus ajustes de perfil o Mis redes.'],
            manager: ['Consulta los perfiles compartidos. Si tu cuenta está vinculada a un jugador, usa Mis redes para administrar tus propios enlaces.'],
            player: ['Completa tus enlaces sociales en Perfil o Mis redes. Comparte solo las plataformas que quieras mostrar; las redes no compartidas no aparecen públicamente.'],
        },
    },
    {
        id: 'manual-cuenta', label: 'Cuenta', title: 'Perfil, apariencia y seguridad', roles: ['admin', 'manager', 'player'],
        summary: 'El menú de usuario permite ajustar el perfil, el aspecto y la seguridad de la cuenta.',
        details: {
            admin: ['Usa Perfil para actualizar tus datos de cuenta; el menú también permite cambiar entre tema claro y oscuro, y cerrar sesión. Revisa las opciones de seguridad del perfil para gestionar los métodos de acceso disponibles.'],
            manager: ['Usa Perfil para actualizar tus datos, cambia el tema desde el menú y cierra sesión al terminar. Si tienes una ficha vinculada, administra tus redes desde Mis redes.'],
            player: ['Mantén tu cuenta separada de tu nick: el perfil de juego se administra en Jugadores por administración. Puedes ajustar el perfil de acceso, el tema y tus redes visibles.'],
        },
    },
];

export function getHelpSectionsForRole(role: HelpRole, permissions: HelpPermissionMap = {}, playerLinked = false): HelpSection[] {
    return sections.filter((section) => {
        if (!section.roles.includes(role)) return false;
        if (section.tab && role === 'manager' && permissions[`tab.${section.tab}`] === false) return false;
        if (section.permission && role === 'manager' && permissions[section.permission] === false) return false;
        if (section.linkedPlayer && !playerLinked) return false;
        return true;
    });
}
