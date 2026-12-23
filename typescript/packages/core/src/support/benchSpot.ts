/** One seat at the repair bench. Readonly: a technician moves, a spot does not. */
export class BenchSpot {
    constructor(
        readonly row: number,
        readonly seat: number,
    ) {}

    /** `this` in a static method is the class the call was made on. */
    static at(row: number, seat: number): BenchSpot {
        return new this(row, seat);
    }

    label(): string {
        return `row ${this.row}, seat ${this.seat}`;
    }
}
