/** One seat at the repair bench. Frozen: a technician moves, a spot does not. */
export class BenchSpot {
    /**
     * @param {number} row
     * @param {number} seat
     */
    constructor(row, seat) {
        this.row = row;
        this.seat = seat;
        Object.freeze(this);
    }

    /**
     * `this` in a static method is the class the call was made on.
     *
     * @param {number} row
     * @param {number} seat
     * @returns {BenchSpot}
     */
    static at(row, seat) {
        return new this(row, seat);
    }

    /** @returns {string} */
    label() {
        return `row ${this.row}, seat ${this.seat}`;
    }
}
