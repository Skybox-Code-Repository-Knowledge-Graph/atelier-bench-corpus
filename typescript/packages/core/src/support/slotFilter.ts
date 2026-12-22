import type { SlotIndex } from "./schedule";

/** A rule for which slots a technician takes, held as a function. */
export class SlotFilter {
    /** The rule itself: a field that holds a function, not a method. */
    readonly accepts: (slot: SlotIndex) => boolean;

    constructor(accepts: (slot: SlotIndex) => boolean) {
        this.accepts = accepts;
    }

    /** The slots the rule lets through, in the order given. */
    keep(slots: readonly SlotIndex[]): SlotIndex[] {
        const kept: SlotIndex[] = [];

        for (const slot of slots) {
            if (this.accepts(slot)) {
                kept.push(slot);
            }
        }

        return kept;
    }

    /** `keep` as a plain function, for code that filters without knowing the rule. */
    keeper(): (slots: readonly SlotIndex[]) => SlotIndex[] {
        return this.keep.bind(this);
    }
}
