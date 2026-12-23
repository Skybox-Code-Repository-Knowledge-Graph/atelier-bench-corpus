<?php

namespace App\Support\Edge;

use Closure;

/**
 * Breadth surface: a closure held in a property and called through it. The
 * parentheses are PHP's own rule: without them the call would look for a
 * method of that name.
 */
final class SlotFilter
{
    private readonly Closure $accepts;

    /** @param Closure(int): bool $accepts */
    public function __construct(Closure $accepts)
    {
        $this->accepts = $accepts;
    }

    /**
     * The slots the closure lets through, in the order given.
     *
     * @param  list<int>  $slots
     * @return list<int>
     */
    public function keep(array $slots): array
    {
        $kept = [];

        foreach ($slots as $slot) {
            if (($this->accepts)($slot)) {
                $kept[] = $slot;
            }
        }

        return $kept;
    }
}
