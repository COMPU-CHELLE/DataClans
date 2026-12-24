/* Generador del formato de inscripción de torneo. */
const tournamentState = {
    open: false,
    teamName: 'Mythic Shadows - Delta',
    tag: 'мѕ・',
    region: '',
    manager: '',
    players: Array(4).fill(''),
    countries: Array(4).fill(''),
    tiktok: Array(4).fill(''),
    output: '',
};

const tournamentCountryOptions = [
    ['VE', '🇻🇪 Venezuela'], ['CO', '🇨🇴 Colombia'], ['MX', '🇲🇽 México'],
    ['US', '🇺🇸 Estados Unidos'], ['PE', '🇵🇪 Perú'], ['AR', '🇦🇷 Argentina'],
    ['CL', '🇨🇱 Chile'], ['EC', '🇪🇨 Ecuador'], ['BR', '🇧🇷 Brasil'],
    ['BO', '🇧🇴 Bolivia'], ['GT', '🇬🇹 Guatemala'], ['HN', '🇭🇳 Honduras'],
    ['SV', '🇸🇻 El Salvador'], ['NI', '🇳🇮 Nicaragua'], ['CR', '🇨🇷 Costa Rica'],
    ['PA', '🇵🇦 Panamá'], ['DO', '🇩🇴 Rep. Dominicana'], ['PR', '🇵🇷 Puerto Rico'],
    ['ES', '🇪🇸 España'], ['OTHER', '🌐 Otro'],
];
const tournamentFlags = Object.fromEntries(tournamentCountryOptions.map(([code, label]) => [code, label.split(' ')[0]]));

function tournamentContext() {
    return window.mythicTournamentContext;
}

window.setTournamentOpen = function (open) {
    tournamentState.open = open;
    tournamentContext().render();
};

window.setTournamentTeam = function (field, value) {
    tournamentState[field] = value;
};

window.setTournamentPlayer = function (index, playerId) {
    const { S, render } = tournamentContext();
    tournamentState.players[index] = playerId;
    tournamentState.tiktok[index] = S.J.find((player) => player.id === playerId)?.socials?.tiktok || '';
    render();
};

window.generateTournamentRegistration = function () {
    const { S, toast, render } = tournamentContext();
    const selected = tournamentState.players.map((id, index) => ({
        player: S.J.find((candidate) => candidate.id === id && candidate.e), index,
    })).filter((entry) => entry.player);
    if (!selected.length) {
        toast('Selecciona al menos un jugador para el torneo');
        return;
    }

    const lines = [
        '𝔽𝕠𝕣𝕞𝕒𝕥𝕠 𝕕𝕖 𝕀𝕟𝕤𝕔𝕣𝕚𝕡𝕔𝕚𝕠𝕟',
        '|  𝑇𝑒𝑎𝑚 𝑁𝑎𝑚𝑒: ' + tournamentState.teamName,
        '| 𝑇𝑎𝑔: ' + tournamentState.tag,
        '| 𝑅𝑒𝑔𝑖𝑜𝑛: ' + tournamentState.region,
        '| 𝑀𝑎𝑛𝑎𝑔𝑒𝑟/𝐿𝑖𝑑𝑒𝑟 : ' + tournamentState.manager,
        '',
        '𝗣𝗟𝗔𝗬𝗘𝗥𝗦',
    ];
    selected.forEach(({ player, index }, position) => {
        const gameName = (player.game_name || player.n || '').trim();
        const taggedName = gameName.startsWith(tournamentState.tag) ? gameName : tournamentState.tag + gameName;
        const flag = tournamentFlags[tournamentState.countries[index]] || '🌐';
        const tiktok = String(tournamentState.tiktok[index] || player.socials?.tiktok || '').replace(/^@/, '');
        const fancyPosition = String(position + 1).replace(/\d/g, (digit) => '𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵'[Number(digit)]);
        lines.push('𝗣' + fancyPosition + '. (' + flag + ') ➺ (' + taggedName + ')');
        lines.push('> 𝐔𝐢𝐝 : ' + (player.uid || ''));
        lines.push('> 𝐓𝐤: ' + tiktok);
    });
    tournamentState.output = lines.join('\n');
    render();
};

window.copyTournamentRegistration = async function () {
    const { toast } = tournamentContext();
    if (!tournamentState.output) return;
    try {
        await navigator.clipboard.writeText(tournamentState.output);
        toast('Inscripción de torneo copiada');
    } catch {
        toast('No se pudo copiar; puedes copiarla desde la vista previa');
    }
};

window.renderMythicTournament = function ({ S, esc, render, toast }) {
    window.mythicTournamentContext = { S, render, toast };
    const button = '<div class=bar><button class=b onclick="setTournamentOpen(!' + tournamentState.open + ')">' + (tournamentState.open ? 'Cerrar torneo' : 'Torneo · Formato de inscripción') + '</button></div>';
    if (!tournamentState.open) return button;

    const input = (label, field, placeholder = '') => '<label>' + label + '<input value="' + esc(tournamentState[field]) + '" placeholder="' + placeholder + '" oninput="setTournamentTeam(\'' + field + '\',this.value)" style="display:block;width:100%"></label>';
    const activePlayers = S.J.filter((player) => player.e);
    const playerRows = tournamentState.players.map((playerId, index) => {
        const player = activePlayers.find((candidate) => candidate.id === playerId);
        const playerOptions = '<option value="">Selecciona jugador</option>' + activePlayers.map((candidate) =>
            '<option value="' + esc(candidate.id) + '"' + (candidate.id === playerId ? ' selected' : '') + '>' + esc(candidate.game_name || candidate.n) + (candidate.uid ? ' · ' + esc(candidate.uid) : '') + '</option>',
        ).join('');
        const countryOptions = '<option value="">País</option>' + tournamentCountryOptions.map(([code, label]) =>
            '<option value="' + code + '"' + (tournamentState.countries[index] === code ? ' selected' : '') + '>' + label + '</option>',
        ).join('');
        return '<div class=bar style="align-items:end"><b>P' + (index + 1) + '</b><label style="flex:2;min-width:220px">Jugador<select onchange="setTournamentPlayer(' + index + ',this.value)" style="display:block;width:100%">' + playerOptions + '</select></label><label>País<select onchange="tournamentCountryChanged(' + index + ',this.value)" style="display:block">' + countryOptions + '</select></label><label style="flex:1;min-width:150px">TikTok<input value="' + esc(tournamentState.tiktok[index] || player?.socials?.tiktok || '') + '" placeholder="usuario" oninput="tournamentTiktokChanged(' + index + ',this.value)" style="display:block;width:100%"></label></div>';
    }).join('');
    return button + '<section class=xl><h3>Formato de inscripción</h3><p class=mu>Elige hasta cuatro jugadores activos. El UID y el nick se toman de sus fichas; TikTok puede editarse para esta inscripción.</p><div class=attendance-hours>' +
        input('Team Name', 'teamName') + input('Tag', 'tag') + input('Region', 'region', 'Ej. LATAM') + input('Manager / Líder', 'manager') +
        '</div>' + playerRows + '<div class=bar><button class=b onclick="generateTournamentRegistration()">Generar inscripción</button><button onclick="copyTournamentRegistration()"' + (tournamentState.output ? '' : ' disabled') + '>Copiar formato</button></div>' +
        (tournamentState.output ? '<label>Vista previa<textarea readonly rows="14" style="display:block;width:100%;font-family:monospace">' + esc(tournamentState.output) + '</textarea></label>' : '') + '</section>';
};

window.tournamentCountryChanged = function (index, value) {
    tournamentState.countries[index] = value;
};

window.tournamentTiktokChanged = function (index, value) {
    tournamentState.tiktok[index] = value;
};
