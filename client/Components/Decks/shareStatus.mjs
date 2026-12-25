/**
 * What each of a deck's snapshots is, by shareId: 'link' (only for people with its link), 'listed'
 * (the one in the published decks: the last published), 'older' (published before that one) or
 * 'withdrawn'.
 * @param {{ shareId: string, published?: string, withdrawn?: string }[]} shares
 * @returns {Object<string, string>}
 */
export function shareStatuses(shares) {
    const [listed] = shares
        .filter((share) => share.published && !share.withdrawn)
        .sort((a, b) => new Date(b.published) - new Date(a.published));

    return Object.fromEntries(
        shares.map((share) => {
            let status = 'link';
            if (share.withdrawn) {
                status = 'withdrawn';
            } else if (share.published) {
                status = share === listed ? 'listed' : 'older';
            }

            return [share.shareId, status];
        })
    );
}
