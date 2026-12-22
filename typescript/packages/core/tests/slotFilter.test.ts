import { describe, expect, it } from "vitest";

import { BenchSpot } from "../src/support/benchSpot";
import { SlotFilter } from "../src/support/slotFilter";

describe("slot filter", () => {
    it("keeps the slots its function accepts", () => {
        const mornings = new SlotFilter((slot) => slot < 8);

        expect(mornings.keep([2, 9, 7, 8])).toEqual([2, 7]);
        expect(Object.hasOwn(SlotFilter.prototype, "accepts")).toBe(false);
    });

    it("hands out keep with its receiver bound", () => {
        const keep = new SlotFilter((slot) => slot % 2 === 0).keeper();

        expect([[1, 2], [3, 4, 6]].map(keep)).toEqual([[2], [4, 6]]);
    });
});

describe("bench spot", () => {
    it("builds a spot of the class it is called on", () => {
        const spot = BenchSpot.at(2, 5);

        expect(spot).toBeInstanceOf(BenchSpot);
        expect(spot.label()).toBe("row 2, seat 5");
    });
});
