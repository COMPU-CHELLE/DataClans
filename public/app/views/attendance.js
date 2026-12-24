/* Vista de Asistencia. El panel principal le pasa el estado y sus acciones. */
window.renderMythicAttendance = function ({
    ACCESS,
    PLAYER_TOOLS,
    S,
    attendanceLinkUrl,
    attendanceRosterFilter,
    attendanceSelection,
    attendanceSlots,
    attendanceSupport,
    canDo,
    dailyHours,
    esc,
    filterAttendanceRoster,
    playerIdentity,
    playerSelfPanel,
    rosterIds,
    supportRosterId,
    attendanceRowsWithSupport,
    attendanceKey,
    attendanceSlotKey,
    copyGlobalAttendance,
    createAttendanceLink,
    showAttendanceSupportMatches,
    addAttendanceSupport,
    toggleAttendance,
    setAttendanceSlot,
    copySelectedAttendance,
    HOR,
    tb,
    tournamentPanel,
}) {
    if (ACCESS.role === 'player') return playerSelfPanel();
    const allAttendanceRows = attendanceRowsWithSupport();
    const visibleAvailability = allAttendanceRows.filter((row) => !attendanceRosterFilter || row.roster_id === attendanceRosterFilter);
    const visibleRosterIds = [...new Set(visibleAvailability.map((row) => row.roster_id))];
    const rosterFilter = '<section class=xl><div class=bar style="align-items:flex-end;flex-wrap:wrap"><label>Roster<select style="display:block;min-width:180px" onchange="filterAttendanceRoster(this.value)"><option value="">Todos los rosters' +
        S.R.map((roster) => '<option value="' + esc(roster.id) + '"' + (attendanceRosterFilter === roster.id ? ' selected' : '') + '>' + esc(roster.n) + '</option>').join('') +
        '</select></label>' +
        ((ACCESS.role === 'admin' || canDo('state.edit')) ? '<button class=b onclick="createAttendanceLink()">Copiar enlace de votación de hoy</button>' : '') +
        (attendanceLinkUrl ? '<input id=attendanceLink readonly value="' + esc(attendanceLinkUrl) + '" aria-label="Enlace de asistencia" style="flex:1;min-width:240px">' : '') +
        '</div><p class=mu>El enlace se activa a las 6:00 a. m. y cierra una hora antes de la primera sala, hora de Ciudad de México. El filtro también define el roster incluido en el enlace.</p>' +
        '<div class=bar style="align-items:flex-end;flex-wrap:wrap"><button class=b onclick="copyGlobalAttendance()">Generar lista global WhatsApp</button></div>' +
        '<div class=bar style="align-items:flex-end;flex-wrap:wrap;margin-top:14px"><b>Agregar jugador de apoyo</b>' +
        '<label>Roster destino<select style="display:block;min-width:150px" onchange="attendanceSupport.rosterId=this.value">' + S.R.map((roster) => '<option value="' + esc(roster.id) + '"' + (roster.id === supportRosterId ? ' selected' : '') + '>' + esc(roster.n) + '</option>').join('') + '</select></label>' +
        '<label>Horario<select style="display:block;min-width:120px" onchange="attendanceSupport.hour=Number(this.value)">' + dailyHours.map((hour) => '<option value="' + hour + '"' + (hour === Number(attendanceSupport.hour) ? ' selected' : '') + '>' + HOR[hour - 7] + '</option>').join('') + '</select></label>' +
        '<label style="min-width:min(320px,100%)">Buscar jugador<div style="position:relative"><input id=attendanceSupportSearch placeholder="Escribe nombre, nick o UID" autocomplete=off oninput="attendanceSupport.playerId=\'\';showAttendanceSupportMatches(this.value)" onfocus="showAttendanceSupportMatches(this.value)" style="display:block;width:100%"><div id=attendanceSupportResults class=attendance-support-results hidden></div></div></label>' +
        '<button class=b onclick="addAttendanceSupport()">Añadir apoyo</button></div></section>';
    const rosterBlocks = visibleRosterIds.map((rosterId) => {
        const rows = visibleAvailability.filter((row) => row.roster_id === rosterId);
        const rosterName = rows[0]?.roster_name || 'Roster';
        const columns = dailyHours.map((hour) => {
            const players = rows.filter((row) => Number(row.hour) === hour);
            const checks = players.map((player) => {
                const key = attendanceKey(rosterId, hour, player.player_id);
                return '<label class=attendance-player><input type=checkbox data-attendance-key="' + esc(key) + '" onchange="toggleAttendance(this.dataset.attendanceKey,this.checked)"' +
                    (attendanceSelection.has(key) ? ' checked' : '') + '> <span>' + playerIdentity(player) + '</span></label>';
            }).join('');
            const slotKey = attendanceSlotKey(rosterId, hour);
            return '<div class=attendance-hour><div class=attendance-hour-head><h4>' + HOR[hour - 7] + '</h4><label>Slot<input class=attendance-slot type=number min=1 max=99 inputmode=numeric placeholder="#" value="' + esc(attendanceSlots[slotKey] || '') + '" data-roster="' + esc(rosterId) + '" data-hour="' + hour + '" oninput="setAttendanceSlot(this.dataset.roster,Number(this.dataset.hour),this.value)"></label></div><p class=mu>' + players.length + ' disponibles</p>' +
                (checks || '<p class=mu>Sin disponibilidad</p>') +
                '<button class=b data-roster="' + esc(rosterId) + '" data-hour="' + hour + '" onclick="copySelectedAttendance(this.dataset.roster,Number(this.dataset.hour))">Generar lista WhatsApp</button></div>';
        }).join('');
        return '<section class=xl><h3>' + esc(rosterName) + '</h3><div class=attendance-hours>' + columns + '</div></section>';
    }).join('');
    const pendingRows = PLAYER_TOOLS.reports.filter((row) => row.status === 'pending' && (!attendanceRosterFilter || row.roster_id === attendanceRosterFilter)).map((row) =>
        '<tr><td>' + esc(row.played_on) + '<td>' + HOR[row.hour - 7] + ' · S' + row.room + '<td>' + esc(row.roster_name) + '<td>' + playerIdentity(row) + '<td>' + row.kills + '<td>Pendiente'
    );
    return '<h2>Asistencia y grupos</h2>' + tournamentPanel() + rosterFilter + '<p class=mu>Selecciona con el check quiénes jugarán. La lista global conserva cada roster y organiza sus jugadores por horario y slot.</p>' +
        (rosterBlocks || '<section class=xl>Los jugadores aún no han marcado disponibilidad.</section>') +
        '<section class=xl><h3>Reportes de kills pendientes</h3>' + tb(['Fecha', 'Sala', 'Roster', 'Jugador', 'Reportó', 'Estado'], pendingRows) + '</section>';
};
