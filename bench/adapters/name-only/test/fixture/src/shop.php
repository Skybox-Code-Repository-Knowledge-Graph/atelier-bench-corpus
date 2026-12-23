<?php
# class Commented {}
use Other\Total as Alias;

define('RATE', 1);

#[Attribute] final readonly class Order extends Base
{
    public const string PREFIX = 'O';
    protected static ?array $total = null;
    private(set) int|string $reference;

    public function __construct(
        private readonly Clock $clock,
        int $plain,
    ) {
        static $cache = [];
        $local = 1;
    }

    abstract protected function &total(): int;
}

enum Status: string
{
    case Open = 'open';

    public function total(): int
    {
        switch ($this) {
            case Closed:
                return 1;
        }
    }
}
