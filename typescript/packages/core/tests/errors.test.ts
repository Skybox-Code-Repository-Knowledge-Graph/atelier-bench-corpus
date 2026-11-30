/**
 * Reads of two declarations nothing else in the lane uses: the `clientVisible` accessor of the
 * domain error base, and the reference parser, whose return type is an inline object type.
 */

import { describe, expect, it } from "vitest";

import { NotFoundError, atelierParseReference } from "@atelier/core";

describe("domain errors and reference parsing", () => {
    it("reads the accessor that says whether a customer may see the error", () => {
        const missing = new NotFoundError("repair order", "AT-2026-999999");

        expect(missing.clientVisible).toBe(true);
    });

    it("splits a formatted reference into its three segments", () => {
        const parts = atelierParseReference("AT-2026-000001");

        expect(parts).toEqual({ prefix: "AT", year: 2026, num: 1 });
    });
});
