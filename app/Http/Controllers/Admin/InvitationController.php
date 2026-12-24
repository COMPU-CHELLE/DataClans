<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreInvitationRequest;
use App\Models\MythicInvitation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Str;

class InvitationController extends Controller
{
    /**
     * Crea un enlace de invitación de un solo uso. El enlace completo se muestra una única vez.
     */
    public function store(StoreInvitationRequest $request): RedirectResponse
    {
        $data = $request->validated();
        $token = Str::random(40);

        MythicInvitation::query()->create([
            'token_hash' => MythicInvitation::hashToken($token),
            'role' => $data['role'],
            'player_id' => $data['player_id'] ?? null,
            'created_by' => $request->user()?->id,
            'expires_at' => now()->addDays((int) $data['days']),
        ]);

        return redirect()
            ->route('admin.users.index')
            ->with('invitation_url', route('invitations.show', ['token' => $token]));
    }

    /**
     * Cancela una invitación pendiente.
     */
    public function destroy(MythicInvitation $invitation): RedirectResponse
    {
        if ($invitation->isUsable()) {
            $invitation->update(['revoked_at' => now()]);
        }

        return back()->with('status', 'Invitación cancelada.');
    }
}
