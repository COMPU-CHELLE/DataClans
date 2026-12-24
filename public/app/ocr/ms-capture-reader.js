/*
 * Lector de capturas de resultado final (COD Mobile · Battle Royale · escuadra).
 * Sin dependencias del navegador: recibe funciones para recortar y reconocer.
 * Zonas en fracciones de la imagen, medidas sobre una captura de 1524×1016.
 */
(function (root) {
    const px = (x1, y1, x2, y2) => [x1 / 1524, y1 / 1016, x2 / 1524, y2 / 1016];

    const CFG = {
        header: px(30, 30, 480, 100),
        detailTitle: px(25, 95, 620, 210),
        detailHeader: px(105, 255, 900, 345),
        detailRows: [
            { name: px(205, 355, 390, 392), kills: px(405, 350, 500, 435) },
            { name: px(205, 450, 390, 487), kills: px(405, 445, 500, 530) },
            { name: px(205, 565, 390, 602), kills: px(405, 540, 500, 625) },
            { name: px(205, 675, 390, 712), kills: px(405, 635, 500, 720) },
        ],
        footer: px(20, 895, 620, 985),
        cards: [px(100, 698, 340, 768), px(470, 698, 710, 768), px(843, 698, 1083, 768), px(1210, 698, 1450, 768)],
        headerThresholds: [120, 140, 170, 200],
        headerScale: 3,
        cardThresholds: [150, 175],
        cardScale: 4,
        footerVariants: [[2, false], [3, false], [2, true], [3, true]],
    };

    // Gris + autocontraste + (opcional) umbral: el texto claro pasa a negro sobre blanco.
    function binarize(rgba, threshold, invert) {
        const n = rgba.length / 4;
        const lum = new Float32Array(n);
        let min = 255, max = 0;
        for (let i = 0; i < n; i++) {
            const v = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
            lum[i] = v;
            if (v < min) min = v;
            if (v > max) max = v;
        }
        const range = Math.max(1, max - min);
        const out = new Uint8ClampedArray(rgba.length);
        for (let i = 0; i < n; i++) {
            const v = Math.round(((lum[i] - min) * 255) / range);
            let o = threshold == null ? v : v > threshold ? 0 : 255;
            if (invert) o = 255 - o;
            out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = o;
            out[i * 4 + 3] = 255;
        }
        return out;
    }

    function toNumber(token) {
        if (!token) return null;
        const map = { O: '0', D: '0', S: '5', I: '1', L: '1', B: '8', Z: '2' };
        const d = token.replace(/[ODSILBZ]/g, (c) => map[c]);
        return /^\d{1,2}$/.test(d) ? +d : null;
    }

    // "ms * COOFAB | @ BAJAS 5"  →  { name, kills, tagged }
    function parseCardText(text) {
        const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        let nameLine = '', killsLine = '';
        if (lines.length >= 2) {
            nameLine = lines[0];
            killsLine = lines[lines.length - 1];
        } else if (lines.length === 1) {
            if (/B[A-Z]{0,3}S|[A-Z]JAS|BAJ/i.test(lines[0]) && !/[•·*°]/.test(lines[0])) killsLine = lines[0];
            else nameLine = lines[0];
        }

        let kills = null;
        const km = killsLine.toUpperCase().match(/^.*?(?:AS|A5)\s*(\S*)\s*$/);
        if (km) kills = toNumber(km[1]);

        let name = '', tagged = false;
        if (nameLine) {
            let m = nameLine.match(/^(?:\S{0,4}\s+)?([\p{L}\p{N}]{1,3})\s*[•·*°>+:.~\-–—]+\s*(.+)$/u);
            if (m) {
                nameLine = m[2];
                tagged = /^[mwvu][s5]$/i.test(m[1]);
            } else if ((m = nameLine.match(/^(?:\S{0,4}\s+)?[mwvu][s5]\s+(.+)$/iu))) {
                nameLine = m[1];
                tagged = true;
            }
            name = nameLine.replace(/[^\p{L}\p{N}._\- ]+/gu, '').replace(/\s+/g, ' ').trim();
        }
        return { name, kills, tagged };
    }

    function validDate(text) {
        const source = String(text || ''),
            local = source.match(/(\d{2}):(\d{2}):(\d{2})\s+(\d{2})[-/](\d{2})[-/](\d{2})/);
        if (local) {
            const [, h, mi, se, a, b, c] = local;
            const yearFirst = +a >= 20 && +a <= 35, year = yearFirst ? 2000 + Number(a) : 2000 + Number(c), mo = yearFirst ? b : b, d = yearFirst ? c : a;
            if (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 && +h <= 23 && +mi <= 59 && +se <= 59) return `${year}-${mo}-${d} ${h}:${mi}:${se}`;
        }
        const m = source.match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
        if (!m) return null;
        const [y, mo, d, h, mi, se] = m.slice(1).map(Number);
        if (y < 2024 || y > 2035 || mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59) return null;
        return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}`;
    }

    function mostVoted(list) {
        const c = {};
        list.forEach((v) => (c[v] = (c[v] || 0) + 1));
        return Object.keys(c).sort((a, b) => c[b] - c[a])[0];
    }

    function normalizeName(value) {
        return String(value || '')
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[0øö]/g, 'o')
            .replace(/[1il|]/g, 'l')
            .replace(/[5]/g, 's')
            .replace(/[ðđ]/g, 'd')
            .replace(/[^a-z0-9]/g, '');
    }

    function editDistance(left, right) {
        const row = Array.from({ length: right.length + 1 }, (_, index) => index);
        for (let i = 1; i <= left.length; i++) {
            let diagonal = row[0];
            row[0] = i;
            for (let j = 1; j <= right.length; j++) {
                const above = row[j];
                row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (left[i - 1] === right[j - 1] ? 0 : 1));
                diagonal = above;
            }
        }
        return row[right.length];
    }

    function matchKnownName(name, candidates) {
        const key = normalizeName(name);
        if (key.length < 3) return name;

        const ranked = [...new Set((candidates || []).filter((candidate) => typeof candidate === 'string' && candidate.trim()))]
            .map((candidate) => ({ candidate: candidate.trim(), key: normalizeName(candidate) }))
            .filter((candidate) => candidate.key.length >= 4)
            .map((candidate) => ({ ...candidate, distance: editDistance(key, candidate.key) }))
            .sort((left, right) => left.distance - right.distance);
        const best = ranked[0], next = ranked[1];
        const maxDistance = key.length >= 8 ? 2 : 1;

        // En capturas pequeñas el OCR suele perder el último carácter (p. ej. MIEL → MIE).
        // Solo completar prefijos cuando hay un único jugador del roster que coincide.
        const uniquePrefix = key.length >= 3 && ranked.filter((candidate) => candidate.key.startsWith(key)).length === 1;
        if (best && ((best.distance <= maxDistance && (!next || next.distance > best.distance)) || uniquePrefix)) {
            return best.candidate;
        }

        return name;
    }

    // "415/22" → [15, 22]: el "#" suele leerse como un 4 (o un 41) pegado al puesto,
    // y el puesto nunca supera el total de equipos.
    function parsePosition(text) {
        const m = String(text || '').match(/(\d{1,4})\s*[\/|]\s*(\d{1,3})/);
        if (!m) return null;
        const total = +m[2];
        if (total < 2 || total > 50) return null;
        for (let cut = 0; cut <= 2 && cut < m[1].length; cut++) {
            const p = +m[1].slice(cut);
            if (p >= 1 && p <= total) return [p, total];
        }
        return null;
    }

    async function readDetailedReport(io, candidateNames) {
        const header = await io.recognize(io.crop(CFG.detailHeader, 3, null, true), { psm: 6 });
        if (!/jugador/i.test(header) || !/(bajas|kills|eliminaciones)/i.test(header)) return null;

        const title = await io.recognize(io.crop(CFG.detailTitle, 3, null, true), { psm: 6, whitelist: '#0123456789/ VICTORIADEROTA' });
        const positionMatch = parsePosition(title),
            result = /victoria|victory/i.test(title) ? 'VICTORIA' : /derrota|defeat/i.test(title) ? 'DERROTA' : null,
            warnings = [];
        let position = result === 'VICTORIA' ? 1 : positionMatch?.[0] ?? null;
        if (position == null) warnings.push('No se pudo leer el puesto (#n/total).');

        const players = [], knownNameKeys = new Set((candidateNames || []).map(normalizeName));
        for (let i = 0; i < CFG.detailRows.length; i++) {
            const row = CFG.detailRows[i], names = [], kills = [];
            for (const [scale, threshold, invert, psm, crisp] of [
                [4, null, true, 7, false],
                [6, null, true, 8, true],
                [6, 155, true, 7, true],
                [8, 165, true, 8, true],
                [4, 140, false, 13, true],
            ]) {
                const nameText = await io.recognize(io.crop(row.name, scale, threshold, invert, crisp), { psm }),
                    nameLines = String(nameText || '').split(/[\r\n]+/).map((line) => line.trim()).filter(Boolean),
                    taggedLine = nameLines.find((line) => /(?:f?m[s5]|мѕ)\s*[>·•*|:._-]/iu.test(line)),
                    nickText = taggedLine
                        ? taggedLine.replace(/^.*?(?:f?m[s5]|мѕ)\s*[>·•*|:._-]+\s*/iu, '')
                        : (nameLines[0] || ''),
                    clean = nickText.split(/[>@]/)[0].replace(/\s+/g, ' ').trim(),
                    candidate = clean.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
                if (candidate.length >= 2 && /[\p{L}\p{N}]/u.test(candidate)) names.push(matchKnownName(candidate, candidateNames));
                const killText = await io.recognize(io.crop(row.kills, 5, threshold, invert), { psm: 7, whitelist: '0123456789ODSILBZ' });
                const match = String(killText || '').match(/[0-9ODSILBZ]{1,2}/i), value = match ? toNumber(match[0].toUpperCase()) : null;
                if (value != null && value <= 99) kills.push(value);
            }
            // Prioriza cualquier lectura que coincida con un jugador conocido; una mala
            // variante (por ejemplo, "pel") no debe ganar por repetirse más veces.
            const knownReads = names.filter((value) => knownNameKeys.has(normalizeName(value))),
                name = names.length ? mostVoted(knownReads.length ? knownReads : names) : '',
                kill = kills.length ? +mostVoted(kills) : null;
            if (!name) warnings.push(`Jugador ${i + 1}: no se pudo leer el nombre.`);
            if (kill == null) warnings.push(`Jugador ${i + 1}: no se pudieron leer las kills.`);
            players.push({ slot: i + 1, name, names: [...new Set(names)], kills: kill, agree: kills.length > 0 && new Set(kills).size === 1 });
        }

        const dates = [];
        for (const [scale, invert] of CFG.footerVariants) {
            const text = await io.recognize(io.crop(CFG.footer, scale, null, invert), { psm: 6 });
            const date = validDate(text);
            if (date) dates.push(date);
        }
        return { result, position, total: positionMatch?.[1] ?? null, capturedAt: dates.length ? mostVoted(dates) : null, players, warnings };
    }

    /**
     * io.crop(zone, scale, threshold|null) → imagen lista para reconocer
     * io.recognize(image, { psm, whitelist }) → texto
     */
    async function readCapture(io, opts) {
        opts = opts || {};
        const detailed = await readDetailedReport(io, opts.candidateNames || []);
        if (detailed) return detailed;
        const warnings = [];

        // --- Cabecera: VICTORIA / DERROTA y "#n/total"
        let result = null;
        const votes = [];
        for (const th of CFG.headerThresholds) {
            const text = (await io.recognize(io.crop(CFG.header, CFG.headerScale, th), { psm: 7, whitelist: '#0123456789/ VICTORIADEROTA' })).toUpperCase();
            if (!result) result = /VICT/.test(text) ? 'VICTORIA' : /[DO]ERR/.test(text) ? 'DERROTA' : null;
            const pt = parsePosition(text.replace(/VICTORIA|DERROTA|[A-Z]/g, ' '));
            if (pt) votes.push(pt[0] + '/' + pt[1]);
        }
        let position = null, total = null;
        if (votes.length) {
            [position, total] = mostVoted(votes).split('/').map(Number);
        }
        if (result === 'VICTORIA') position = 1; // una victoria siempre es el puesto 1
        if (opts.requireHeader && !result && position == null) return null; // no es la pantalla de resultados
        if (position == null) warnings.push('No se pudo leer el puesto (#n/total).');

        // --- Pie: fecha y hora impresas (se valida que sea una fecha posible: el OCR confunde 0/8)
        const dates = [];
        for (const [scale, invert] of CFG.footerVariants) {
            const text = await io.recognize(io.crop(CFG.footer, scale, null, invert), { psm: 6 });
            const d = validDate(text);
            if (d) dates.push(d);
        }

        // --- Jugadores
        const players = [];
        for (let i = 0; i < CFG.cards.length; i++) {
            const variants = [];
            const kills = [];
            for (const th of CFG.cardThresholds) {
                const r = parseCardText(await io.recognize(io.crop(CFG.cards[i], CFG.cardScale, th), { psm: 6 }));
                if (r.name) variants.push(r);
                if (r.kills != null) kills.push(r.kills);
            }
            const agree = kills.length === CFG.cardThresholds.length && new Set(kills).size === 1;
            const finalKills = kills.length ? +mostVoted(kills) : null;
            const primaryRead = (variants.find((v) => v.tagged) || variants[0] || {}).name || '';
            // En las tarjetas de resultado el texto suele ser pequeño y puede
            // confundir caracteres (por ejemplo, CODFAB como CODFA1). Vincula
            // cada variante con los nicks conocidos antes de escoger la lectura.
            const names = [...new Set(variants.map((v) => matchKnownName(v.name, opts.candidateNames || [])))];
            const primary = names.find((name) => normalizeName(name) === normalizeName(primaryRead))
                || matchKnownName(primaryRead, opts.candidateNames || []);
            if (!primary) warnings.push(`Jugador ${i + 1}: no se pudo leer el nombre.`);
            if (finalKills == null) warnings.push(`Jugador ${i + 1}: no se pudieron leer las kills.`);
            else if (!agree) warnings.push(`Jugador ${i + 1}: las lecturas de kills no coinciden (${[...new Set(kills)].join(' / ')}).`);
            players.push({ slot: i + 1, name: primary, names, kills: finalKills, agree });
        }

        return { result, position, total, capturedAt: dates.length ? mostVoted(dates) : null, players, warnings };
    }

    const api = { CFG, binarize, parseCardText, parsePosition, validDate, readCapture };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.MSCapture = api;
})(typeof self !== 'undefined' ? self : this);
