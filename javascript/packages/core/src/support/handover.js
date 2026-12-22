/**
 * Who carries a device between the counter and the bench.
 *
 * `Courier` reaches `hasNameTag` by two paths: its base class mixes the
 * object in, and so does `hasReceipt`, the mixin the courier adds on top.
 */

/**
 * The root mixin: anyone who handles a device wears a name tag.
 *
 * @type {{ nameTag(): string }}
 */
export const hasNameTag = {
    /**
     * @this {{ name: string }}
     * @returns {string}
     */
    nameTag() {
        return `[${this.name}]`;
    },
};

/** The person at the counter. */
export class CounterClerk {
    /** @param {string} name */
    constructor(name) {
        this.name = name;
    }
}

Object.assign(CounterClerk.prototype, hasNameTag);

/**
 * A mixin built on {@link hasNameTag}: a receipt is signed with the tag.
 *
 * @type {{ nameTag(): string, receiptFor(device: string): string }}
 */
export const hasReceipt = {
    ...hasNameTag,

    /**
     * @param {string} device
     * @returns {string}
     */
    receiptFor(device) {
        return `${this.nameTag()} received ${device}`;
    },
};

/** Takes a device from the counter to the bench and signs for it. */
export class Courier extends CounterClerk {
    /** @returns {string} */
    route() {
        return `${this.name}: counter to bench`;
    }
}

Object.assign(Courier.prototype, hasReceipt);
