/** A rule for which slots a technician takes, held as a function. */
export class SlotFilter {
    /**
     * The rule itself: a field that holds a function, not a method.
     *
     * @type {(slot: number) => boolean}
     */
    accepts;

    /** @param {(slot: number) => boolean} accepts */
    constructor(accepts) {
        this.accepts = accepts;
    }

    /**
     * The slots the rule lets through, in the order given.
     *
     * @param {readonly number[]} slots
     * @returns {number[]}
     */
    keep(slots) {
        const kept = [];

        for (const slot of slots) {
            if (this.accepts(slot)) {
                kept.push(slot);
            }
        }

        return kept;
    }
}
