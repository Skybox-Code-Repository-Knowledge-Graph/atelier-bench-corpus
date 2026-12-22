import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BenchSpot } from "@atelier/core/support/benchSpot.js";
import { CounterClerk, Courier, hasNameTag } from "@atelier/core/support/handover.js";
import { SlotFilter } from "@atelier/core/support/slotFilter.js";

describe("handover", () => {
    it("gives the courier one name tag, whichever parent it comes from", () => {
        const courier = new Courier("Sam");

        assert.equal(courier.route(), "Sam: counter to bench");
        assert.equal(courier.receiptFor("laptop 7"), "[Sam] received laptop 7");
        assert.equal(Courier.prototype.nameTag, hasNameTag.nameTag);
        assert.equal(CounterClerk.prototype.nameTag, hasNameTag.nameTag);
    });
});

describe("slot filter", () => {
    it("keeps the slots its function accepts", () => {
        const mornings = new SlotFilter((slot) => slot < 8);

        assert.deepEqual(mornings.keep([2, 9, 7, 8]), [2, 7]);
        assert.ok(!Object.hasOwn(SlotFilter.prototype, "accepts"));
    });
});

describe("bench spot", () => {
    it("builds a frozen spot of the class it is called on", () => {
        const spot = BenchSpot.at(2, 5);

        assert.ok(spot instanceof BenchSpot);
        assert.equal(spot.label(), "row 2, seat 5");
        assert.throws(() => {
            spot.row = 3;
        }, TypeError);
    });
});
