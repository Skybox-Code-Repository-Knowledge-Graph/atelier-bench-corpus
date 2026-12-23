import { total as alias } from "./other";
/* function commented() {} */

export const rate = 1, second = 2;
const { picked } = config;

export default abstract class Order<T> extends Base {
    static #count = 0;
    declare readonly reference?: string;
    @logged() total(): number;
    get price(): number {
        const local = 1;
        if (local) {
            return local;
        }
    }
    async *lines<U>(): AsyncGenerator<U> {}

    constructor(
        private readonly clock: Clock,
        plain: string,
    ) {
        super();
    }
}

export interface Priced {
    readonly total: number;
    price?(at: Date): number;
}

type Shape = {
    kind: "a";
};

export const enum Status {
    Open = "open",
    Closed,
}

declare global {
    var shopReady: boolean;
}

export namespace Shop {
    export function open(): void {}
    export let door = 1;
}

export type Alias<T> = T[];

class Documented {
    /**
    * total: the sum of the lines
    */
}

const later = await import("./later");
const pending = import("./later");
