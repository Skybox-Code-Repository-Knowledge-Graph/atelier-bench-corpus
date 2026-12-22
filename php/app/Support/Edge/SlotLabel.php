<?php

namespace App\Support\Edge;

use Stringable;

/**
 * Breadth surface: a string conversion that no line names. Slot 0 starts at
 * 08:00 and each slot lasts half an hour.
 */
final readonly class SlotLabel implements Stringable
{
    public function __construct(private int $slot)
    {
    }

    public function __toString(): string
    {
        return sprintf('%02d:%02d', 8 + intdiv($this->slot, 2), ($this->slot % 2) * 30);
    }

    /** Interpolation converts both labels, and neither call is written out. */
    public static function range(self $first, self $last): string
    {
        return "{$first} to {$last}";
    }
}
