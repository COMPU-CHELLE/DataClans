export function playerDisplayName(name: string | null | undefined, gameName: string | null | undefined): string {
    const realName = (name ?? '').trim();
    const nickname = (gameName ?? '').split(',')[0].trim();
    if (!nickname || nickname.toLocaleLowerCase() === realName.toLocaleLowerCase()) return realName || nickname;
    return `${realName || nickname} (${nickname})`;
}
