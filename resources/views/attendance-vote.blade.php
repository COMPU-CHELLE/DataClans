<!doctype html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#170b3b">
    <title>Asistencia · Mythic Shadows</title>
    <style>
        :root { color-scheme: dark; font-family: system-ui, -apple-system, Segoe UI, sans-serif; background:#100923; color:#f8f5ff; }
        * { box-sizing:border-box; }
        body { margin:0; min-height:100vh; padding:24px 14px; background:radial-gradient(ellipse at top,#35206c 0,#100923 60%); }
        main { width:min(620px,100%); margin:0 auto; }
        .card { padding:clamp(18px,5vw,30px); border:1px solid #6545a4; border-radius:18px; background:#1b1230; box-shadow:0 18px 60px #07030c88; }
        .brand-header { display:flex; align-items:center; gap:14px; }
        .brand-logo { width:64px; height:64px; flex:none; object-fit:contain; border:1px solid #6545a4; border-radius:14px; background:#100923; padding:5px; }
        .brand-fallback { display:grid; width:64px; height:64px; flex:none; place-items:center; border:1px solid #6545a4; border-radius:14px; background:#2d2050; color:#e7dfff; font-size:21px; font-weight:800; }
        h1 { margin:0; font-size:clamp(21px,6vw,30px); line-height:1.15; }
        h2 { margin:24px 0 10px; font-size:18px; }
        p { color:#c9bedf; line-height:1.5; }
        .meta { display:flex; flex-wrap:wrap; gap:8px; margin:14px 0; }
        .pill { padding:7px 10px; border-radius:999px; background:#2d2050; color:#e7dfff; font-size:13px; }
        input[type=search] { width:100%; min-height:48px; margin:8px 0; padding:12px; border:1px solid #665393; border-radius:10px; background:#120c22; color:white; font-size:16px; }
        .players { display:none; gap:8px; max-height:280px; overflow:auto; padding:4px; }
        .players.search-open { display:grid; }
        .player { display:flex; align-items:center; gap:11px; min-height:50px; padding:10px 12px; border:1px solid #463662; border-radius:10px; background:#211735; cursor:pointer; }
        .player[hidden] { display:none !important; }
        .no-player-results { display:none; padding:10px 12px; color:#b9accf; font-size:14px; }
        .player:has(input:checked) { border-color:#a78bfa; background:#34225b; }
        input[type=radio], input[type=checkbox] { width:20px; height:20px; accent-color:#a78bfa; flex:none; }
        .player strong { display:block; }
        .player small { color:#b9accf; }
        .hours { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px; }
        .hour { display:flex; align-items:center; gap:9px; min-height:52px; padding:10px; border:1px solid #463662; border-radius:10px; background:#211735; }
        button { width:100%; min-height:50px; margin-top:18px; border:0; border-radius:10px; background:#7c3aed; color:white; font-weight:700; font-size:16px; cursor:pointer; }
        button:disabled { opacity:.5; cursor:not-allowed; }
        .notice { padding:12px; border-radius:10px; background:#224332; color:#c4f5d6; }
        .error { color:#ffb4b4; }
        .muted { color:#b9accf; font-size:13px; }
        @media(max-width:380px) { .hours { grid-template-columns:1fr; } .brand-logo,.brand-fallback { width:52px; height:52px; } .brand-header { gap:10px; } }
    </style>
</head>
<body>
<main>
    <section class="card">
        <header class="brand-header">
            @if ($clanLogo)
                <img class="brand-logo" src="{{ $clanLogo }}" alt="Logo de {{ $clanName }}">
            @else
                <span class="brand-fallback" aria-hidden="true">MS</span>
            @endif
            <h1>MI ASISTENCIA</h1>
        </header>
        <p>{{ ucfirst($dateLabel) }}</p>
        <div class="meta">
            <span class="pill">Abre 6:00 a. m. · hora de Ciudad de México</span>
            <span class="pill">Cierra {{ $closesLabel }} · una hora antes de la primera sala</span>
        </div>

        @if (session('attendance_success'))
            <p class="notice">{{ session('attendance_success') }}</p>
        @endif

        @if (! $isToday)
            <p class="notice">Este enlace corresponde a otra fecha y ya no recibe votos.</p>
        @elseif (! $canVote)
            <p class="notice">
                @if (now('America/Mexico_City')->lt(\Illuminate\Support\Carbon::parse($link->opens_at, 'America/Mexico_City')))
                    La votación abre hoy a las 6:00 a. m., hora de Ciudad de México.
                @else
                    La votación de hoy ya cerró.
                @endif
            </p>
        @elseif ($players->isEmpty())
            <p class="notice">No hay jugadores activos disponibles para esta votación.</p>
        @else
            <p>Busca tu nombre o username, selecciónate y marca las horas en que puedes jugar hoy. Puedes volver a cambiar tu voto antes del cierre.</p>
            <form method="POST" action="{{ route('attendance.vote.submit', ['token' => $formToken]) }}">
                @csrf
                <h2>1. Selecciona tu nombre</h2>
                <input type="search" id="player-search" placeholder="Buscar nombre o username" autocomplete="off" aria-label="Buscar jugador">
                <div class="players" id="player-list">
                    @foreach ($players as $player)
                        @php
                            $displayName = $player->name.($player->game_name ? ' ('.$player->game_name.')' : '');
                            $needle = mb_strtolower($player->name.' '.$player->username.' '.$player->game_name);
                            $currentHours = $existingVotes->get($player->id, []);
                        @endphp
                        <label class="player" data-search="{{ $needle }}">
                            <input type="radio" name="player_id" value="{{ $player->id }}" data-hours="{{ implode(',', $currentHours) }}" required>
                            <span><strong>{{ $displayName }}</strong><small>{{ $player->roster_name }}</small></span>
                        </label>
                    @endforeach
                </div>
                <p class="no-player-results" id="no-player-results">No encontramos ese jugador. Prueba con su nombre o username.</p>
                <h2>2. Horarios disponibles</h2>
                <div class="hours">
                    @foreach ($availableHours as $hour)
                        <label class="hour"><input type="checkbox" name="hours[]" value="{{ $hour }}"> {{ $hour }}:00 p. m.</label>
                    @endforeach
                </div>
                <p class="muted">Si no puedes jugar hoy, deja todos los horarios sin marcar.</p>
                @error('player_id') <p class="error">{{ $message }}</p> @enderror
                @error('hours') <p class="error">{{ $message }}</p> @enderror
                <button type="submit">Registrar mi asistencia</button>
            </form>
        @endif
    </section>
</main>
<script>
    const search = document.getElementById('player-search');
    const choices = [...document.querySelectorAll('.player')];
    const hourChecks = [...document.querySelectorAll('input[name="hours[]"]')];
    const noResults = document.getElementById('no-player-results');
    const normalize = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();

    search?.addEventListener('input', () => {
        const query = normalize(search.value.trim());
        let visible = 0;
        choices.forEach((choice) => {
            choice.hidden = !normalize(choice.dataset.search).includes(query);
            if (!choice.hidden) visible++;
        });
        const list = document.getElementById('player-list');
        list?.classList.toggle('search-open', query.length > 0 && visible > 0);
        if (noResults) noResults.style.display = query.length > 0 && visible === 0 ? 'block' : 'none';
    });

    document.querySelectorAll('input[name="player_id"]').forEach((radio) => {
        radio.addEventListener('change', () => {
            const saved = new Set(radio.dataset.hours.split(',').filter(Boolean));
            hourChecks.forEach((check) => {
                check.checked = saved.has(check.value);
            });
        });
    });
</script>
</body>
</html>
