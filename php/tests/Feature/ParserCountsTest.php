<?php

namespace Tests\Feature;

use FilesystemIterator;
use PhpParser\Node;
use PhpParser\NodeFinder;
use PhpParser\NodeTraverser;
use PhpParser\NodeVisitor\ParentConnectingVisitor;
use PhpParser\ParserFactory;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use Tests\TestCase;

/**
 * Recounts the keyed counts of bench/tasks.json that are read off the syntax tree (issue #223,
 * B4), each under the rule the lane notes state:
 *
 * - document_symbol: the class-likes, their constants, enum cases, properties (a promoted
 *   constructor parameter is a property) and methods, plus the functions and constants declared at
 *   namespace level. The names are held against the key's own `symbols` list, the N its note
 *   states and `min_symbols = floor(0.75 * N)`, so one more or one fewer symbol turns it red.
 * - multi-parent: the types the asked declaration names in its extends and implements clauses,
 *   against the key's lists of declaration lines and the extends_count and implements_count.
 * - import-precision of kind group_use: the names one brace-group `use` statement binds.
 * - call_hierarchy floors: the notes say a floor on calling functions, equal to the number of
 *   listed sites, each in a different caller, with the tree holding at least that many, and they
 *   state how many callers the tree holds. The recount takes the innermost method, function,
 *   closure or arrow function around a call as the caller and holds all of that against the tree.
 *
 * The asked names are read from the tasks and never written here: this directory is part of what
 * the reference recounts walk. Limits, by name: a call is matched by method name, not by receiver
 * type, so a same-named method of another class would count (the assertion against the stated
 * caller count would name it); a type is matched by its short name.
 */
class ParserCountsTest extends TestCase
{
    private const ROOTS = ['app', 'bootstrap', 'config', 'database', 'lang', 'resources', 'routes', 'tests'];

    /** @var array<string, mixed> */
    private array $manifest;

    protected function setUp(): void
    {
        parent::setUp();
        $this->manifest = json_decode((string) file_get_contents(base_path('bench/tasks.json')), true);
    }

    public function test_document_symbols_follow_the_file(): void
    {
        $tasks = $this->tasksWhere(fn (array $task): bool => $task['surface'] === 'document_symbol');
        $this->assertGreaterThanOrEqual(2, count($tasks));

        foreach ($tasks as $task) {
            $symbols = $this->symbolsOf($task['from']['file']);
            $stated = preg_match('/N = (\d+)/', $task['note'], $found) === 1 ? (int) $found[1] : -1;

            $this->assertSame($this->sorted($task['expect']['symbols']), $this->sorted($symbols), $task['id'].': symbols');
            $this->assertSame($stated, count($symbols), $task['id'].': N in the note');
            $this->assertSame((int) floor(0.75 * count($symbols)), $task['expect']['min_symbols'], $task['id'].': min_symbols');
            foreach ($task['expect']['must_include'] as $name) {
                $this->assertContains($name, $symbols, $task['id'].': must_include');
            }
        }
    }

    public function test_parents_follow_the_declaration(): void
    {
        $tasks = $this->tasksWhere(fn (array $task): bool => $task['surface'] === 'multi-parent');
        $this->assertGreaterThanOrEqual(2, count($tasks));

        foreach ($tasks as $task) {
            $declaration = (new NodeFinder)->findFirst(
                $this->parse($task['from']['file']),
                fn (Node $node): bool => $node instanceof Node\Stmt\ClassLike && $node->name?->toString() === $task['from']['symbol'],
            );
            $this->assertNotNull($declaration, $task['id'].': declaration');

            $extends = $declaration instanceof Node\Stmt\Interface_ ? $declaration->extends : array_filter([$declaration->extends]);
            $implements = $declaration instanceof Node\Stmt\Class_ ? $declaration->implements : [];
            $short = fn (Node\Name $name): string => $name->getLast();
            $found = array_map($short, [...$extends, ...$implements]);
            $keyed = array_map(
                fn (array $site): string => preg_match('/(?:class|interface|trait)\s+(\w+)/', $site['needle'], $name) === 1 ? $name[1] : '',
                $task['expect']['implementations'],
            );
            foreach ($task['expect']['implementations'] as $site) {
                $this->lineOf($site);
            }

            $this->assertSame($this->sorted($keyed), $this->sorted($found), $task['id'].': parents');
            $this->assertCount($task['expect']['exact_count'], $found, $task['id'].': exact_count');
            if (isset($task['expect']['extends_count'])) {
                $this->assertCount($task['expect']['extends_count'], $extends, $task['id'].': extends_count');
                $this->assertCount($task['expect']['implements_count'], $implements, $task['id'].': implements_count');
            }
        }
    }

    public function test_group_use_binds_the_names_the_key_counts(): void
    {
        $tasks = $this->tasksWhere(fn (array $task): bool => ($task['expect']['kind'] ?? null) === 'group_use');
        $this->assertNotEmpty($tasks);

        foreach ($tasks as $task) {
            $group = (new NodeFinder)->findFirst(
                $this->parse($task['from']['file']),
                fn (Node $node): bool => $node instanceof Node\Stmt\GroupUse && $node->prefix->getLast() === $task['from']['symbol'],
            );
            $this->assertNotNull($group, $task['id'].': group use');
            $bound = array_map(fn (Node\UseItem $item): string => $item->name->toString(), $group->uses);
            $keyed = array_map(
                fn (array $site): string => preg_match('/class\s+(\w+)/', $site['needle'], $name) === 1 ? $name[1] : '',
                $task['expect']['known_sites'],
            );
            foreach ($task['expect']['known_sites'] as $site) {
                $this->lineOf($site);
            }

            $this->assertSame($this->sorted($keyed), $this->sorted($bound), $task['id'].': names');
            $this->assertCount($task['expect']['exact_count'], $bound, $task['id'].': exact_count');
        }
    }

    public function test_call_hierarchy_floors_follow_the_callers(): void
    {
        $tasks = $this->tasksWhere(fn (array $task): bool => isset($task['expect']['min_incoming']));
        $this->assertGreaterThanOrEqual(2, count($tasks));

        foreach ($tasks as $task) {
            $symbol = $task['from']['symbol'];
            $callers = [];
            $callLines = [];
            foreach ($this->laneFiles() as $relative) {
                $traverser = new NodeTraverser(new ParentConnectingVisitor);
                $tree = $traverser->traverse($this->parse($relative));
                $calls = (new NodeFinder)->find($tree, fn (Node $node): bool => ($node instanceof Node\Expr\MethodCall || $node instanceof Node\Expr\NullsafeMethodCall || $node instanceof Node\Expr\StaticCall)
                    && $node->name instanceof Node\Identifier
                    && $node->name->toString() === $symbol);
                foreach ($calls as $call) {
                    $holder = $call->getAttribute('parent');
                    while ($holder !== null && ! ($holder instanceof Node\FunctionLike)) {
                        $holder = $holder->getAttribute('parent');
                    }
                    $callers[$relative.':'.($holder?->getStartLine() ?? 0)] = true;
                    $callLines[$relative.':'.$call->getStartLine()] = $relative.':'.($holder?->getStartLine() ?? 0);
                }
            }

            $listed = array_map(fn (array $site): string => $this->lineOf($site), $task['expect']['incoming_includes']);
            $this->assertCount($task['expect']['min_incoming'], $listed, $task['id'].': floor equals the listed sites');
            foreach ($listed as $at) {
                $this->assertArrayHasKey($at, $callLines, $task['id'].': '.$at.' holds no call of the asked name');
            }
            $this->assertCount(count($listed), array_unique(array_map(fn (string $at): string => $callLines[$at], $listed)), $task['id'].': listed sites share a caller');
            $this->assertGreaterThanOrEqual($task['expect']['min_incoming'], count($callers), $task['id'].': callers in the tree');
            $stated = preg_match('/(?<![A-Za-z0-9_])'.preg_quote($symbol, '/').'(?:\(\))? has (\d+) callers/', $this->manifest['notes'], $found) === 1 ? (int) $found[1] : -1;
            $this->assertSame($stated, count($callers), $task['id'].': callers the notes state');
        }
    }

    /** @return list<string> the names of the symbols a file declares under the notes' rule */
    private function symbolsOf(string $file): array
    {
        $names = [];
        $tree = $this->parse($file);
        $finder = new NodeFinder;
        foreach ($finder->findInstanceOf($tree, Node\Stmt\ClassLike::class) as $type) {
            if ($type->name === null) {
                continue;
            }
            $names[] = $type->name->toString();
            foreach ($type->stmts as $member) {
                if ($member instanceof Node\Stmt\ClassConst) {
                    foreach ($member->consts as $const) {
                        $names[] = $const->name->toString();
                    }
                } elseif ($member instanceof Node\Stmt\Property) {
                    foreach ($member->props as $property) {
                        $names[] = '$'.$property->name->toString();
                    }
                } elseif ($member instanceof Node\Stmt\EnumCase) {
                    $names[] = $member->name->toString();
                } elseif ($member instanceof Node\Stmt\ClassMethod) {
                    $names[] = $member->name->toString();
                    foreach ($member->params as $parameter) {
                        if ($parameter->isPromoted()) {
                            $names[] = '$'.$parameter->var->name;
                        }
                    }
                }
            }
        }
        foreach ($finder->findInstanceOf($tree, Node\Stmt\Function_::class) as $function) {
            $names[] = $function->name->toString();
        }
        foreach ($finder->findInstanceOf($tree, Node\Stmt\Const_::class) as $statement) {
            foreach ($statement->consts as $const) {
                $names[] = $const->name->toString();
            }
        }

        return $names;
    }

    /** @return array<int, Node\Stmt> */
    private function parse(string $relative): array
    {
        return (new ParserFactory)->createForNewestSupportedVersion()->parse((string) file_get_contents(base_path($relative))) ?? [];
    }

    /** @return list<array<string, mixed>> */
    private function tasksWhere(callable $keep): array
    {
        return array_values(array_filter($this->manifest['tasks'], $keep));
    }

    /** @return list<string> lane-relative paths of the PHP files under ROOTS, Blade templates apart */
    private function laneFiles(): array
    {
        $paths = [];
        foreach (self::ROOTS as $root) {
            $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(base_path($root), FilesystemIterator::SKIP_DOTS));
            foreach ($files as $file) {
                if ($file->isFile() && str_ends_with($file->getFilename(), '.php') && ! str_ends_with($file->getFilename(), '.blade.php')) {
                    $paths[] = ltrim(substr($file->getPathname(), strlen(base_path())), '/');
                }
            }
        }
        sort($paths);

        return $paths;
    }

    /** `file:line` of a file-and-needle pair; the needle must sit on exactly one line. */
    private function lineOf(array $site): string
    {
        $hits = [];
        foreach (explode("\n", (string) file_get_contents(base_path($site['file']))) as $index => $line) {
            if (str_contains($line, $site['needle'])) {
                $hits[] = $index + 1;
            }
        }
        $this->assertCount(1, $hits, $site['file'].': needle resolves to '.count($hits).' lines');

        return $site['file'].':'.$hits[0];
    }

    /**
     * @param  list<string>  $values
     * @return list<string>
     */
    private function sorted(array $values): array
    {
        sort($values);

        return $values;
    }
}
