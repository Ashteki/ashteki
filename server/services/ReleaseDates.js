/**
 * Date rules shared by card packs and precon decks. Dates are strings such as "2027-01-15";
 * a plain date means midnight UTC.
 */

/**
 * Not released yet at `now`. Without a releaseDate (missing or undefined) the item is released.
 * A null or unparseable releaseDate means "no date yet", which keeps the item unreleased.
 */
function isUnreleased(item, now) {
    if (item.releaseDate === undefined) {
        return false;
    }

    const releaseTime = Date.parse(item.releaseDate);
    return !(releaseTime <= now.getTime());
}

/** Withdrawn at `now`: its withdrawDate has been reached. Null or missing means never. */
function isWithdrawn(item, now) {
    if (item.withdrawDate === undefined || item.withdrawDate === null) {
        return false;
    }

    return Date.parse(item.withdrawDate) <= now.getTime();
}

/** Restricted if flagged by hand, not released yet, or withdrawn. */
function isRestricted(item, now) {
    return !!item.restricted || isUnreleased(item, now) || isWithdrawn(item, now);
}

module.exports = { isUnreleased, isWithdrawn, isRestricted };
