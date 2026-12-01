<?php

namespace Tests\Feature;

use FilesystemIterator;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use Tests\TestCase;

/**
 * Recounts the references keys of bench/tasks.json (issue #223): a function declared at
 * namespace level, a method, a class, a trait, a constant, and the two keys whose symbol is a
 * string (a Pennant flag, a Livewire event name). The counts were made by hand; without this test
 * one more line naming a counted symbol left the verifier and the suite green.
 *
 * The asked name is read from the task (from.symbol) and never written here: this directory is
 * part of what is counted. A site is a line on which a name token of the PHP source is that
 * name, the line asked from excepted; comments, docblocks and string literals are other tokens,
 * so they are never sites, as the references rule of the notes says. A `use function` import of
 * the name is a site: the name there follows `use function`, so it is an import, not a declaration.
 * A key whose symbol is not an identifier is a string: a site is a line that holds a string token
 * of exactly that value. In a Blade template a site of a name is a line that holds the name as a
 * whole word outside a Blade comment, and a site of a string key is a line that holds the value
 * quoted (single or double quotes) outside a Blade comment.
 * Three kinds of line are never counted: a declaration of a member of the same name in another
 * class (the name token follows the function keyword), a line the key lists as an optional site,
 * which the notes accept but never count, and a line NAMESAKES lists with its reason.
 *
 * Limits, by name: the recount matches the name, not the binding, so a call of a same-named
 * method on another receiver would count (the assertion against the keyed lines names it, and
 * NAMESAKES holds the one the lane has today); and it reads the directories listed in ROOTS, not vendor, storage,
 * public, fixtures or bench.
 */
class ReferenceCountsTest extends TestCase
{
    private const BY_NAME = [
        'refs-format-reference',
        'refs-transition-to',
        'refs-consumed-quantity',
        'refs-trait-usage',
        'refs-attribute-usage',
        'refs-money-class',
        'refs-dataset-seeded',
        'refs-row-from-cents',
        'refs-report-registry',
        'rel-morphedbymany',
        'refs-string-event-name',
        'int-pennant-flag',
    ];

    /** Lines whose only mention is another symbol of the same name, each with the reason a reader can check. */
    private const NAMESAKES = [
        'rel-morphedbymany' => [
            ['file' => 'app/Models/Part.php', 'needle' => "->repairOrders()->sum('part_repair_order.quantity')", 'why' => 'a call of the relation of the same name that Part declares for itself'],
        ],
    ];

    private const ROOTS = ['app', 'bootstrap', 'config', 'database', 'lang', 'resources', 'routes', 'tests'];

    public function test_every_keyed_references_count_follows_the_tree(): void
    {
        $tasks = array_column(
            json_decode((string) file_get_contents(base_path('bench/tasks.json')), true)['tasks'],
            null,
            'id',
        );

        foreach (self::BY_NAME as $id) {
            $this->assertArrayHasKey($id, $tasks);
            $task = $tasks[$id];
            $symbol = $task['from']['symbol'];
            $optional = array_map(fn (array $site): string => $this->lineOf($site), $task['expect']['optional_sites'] ?? []);
            $counted = array_values(array_diff(
                preg_match('/^[A-Za-z_][A-Za-z0-9_]*$/', $symbol) === 1 ? $this->linesNaming($symbol) : $this->linesHoldingString($symbol),
                [$this->lineOf($task['from'])],
                $optional,
                array_map(fn (array $site): string => $this->lineOf($site), self::NAMESAKES[$id] ?? []),
            ));
            $keyed = array_map(fn (array $site): string => $this->lineOf($site), $task['expect']['known_sites']);

            $this->assertSame($this->sorted($keyed), $this->sorted($counted), $id.': known_sites');
            $this->assertCount($task['expect']['exact_count'], $counted, $id.': exact_count');
        }
    }

    /** @return list<string> `file:line` of every line of the lane on which code names the function */
    private function linesNaming(string $name): array
    {
        $found = [];
        foreach ($this->laneFiles() as $relative) {
            $source = (string) file_get_contents(base_path($relative));
            if (str_ends_with($relative, '.blade.php')) {
                $withoutComments = $this->withoutBladeComments($source);
                foreach (explode("\n", $withoutComments) as $index => $line) {
                    if (preg_match('/(?<![A-Za-z0-9_])'.preg_quote($name, '/').'(?![A-Za-z0-9_])/', $line) === 1) {
                        $found[$relative.':'.($index + 1)] = true;
                    }
                }

                continue;
            }
            $previous = null;
            $beforePrevious = null;
            foreach (token_get_all($source) as $token) {
                if (is_array($token) && in_array($token[0], [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT], true)) {
                    continue;
                }
                // A name right after `function` is a declaration, except in `use function Ns\name;`, which is an import and a site (notes N16).
                $declaration = is_array($previous) && $previous[0] === T_FUNCTION && ! (is_array($beforePrevious) && $beforePrevious[0] === T_USE);
                if (is_array($token) && in_array($token[0], [T_STRING, T_NAME_QUALIFIED, T_NAME_FULLY_QUALIFIED], true) && ! $declaration) {
                    $segments = explode('\\', $token[1]);
                    if (end($segments) === $name) {
                        $found[$relative.':'.$token[2]] = true;
                    }
                }
                $beforePrevious = $previous;
                $previous = $token;
            }
        }

        return array_keys($found);
    }

    /** @return list<string> `file:line` of every line of the lane that holds a string token of exactly that value */
    private function linesHoldingString(string $value): array
    {
        $found = [];
        foreach ($this->laneFiles() as $relative) {
            $source = (string) file_get_contents(base_path($relative));
            if (str_ends_with($relative, '.blade.php')) {
                foreach (explode("\n", $this->withoutBladeComments($source)) as $index => $line) {
                    if (str_contains($line, "'".$value."'") || str_contains($line, '"'.$value.'"')) {
                        $found[$relative.':'.($index + 1)] = true;
                    }
                }

                continue;
            }
            foreach (token_get_all($source) as $token) {
                if (is_array($token) && $token[0] === T_CONSTANT_ENCAPSED_STRING && trim($token[1], '\'"') === $value) {
                    $found[$relative.':'.$token[2]] = true;
                }
            }
        }

        return array_keys($found);
    }

    /** The source with every `{{-- --}}` comment blanked, its line breaks kept so line numbers hold. */
    private function withoutBladeComments(string $source): string
    {
        return (string) preg_replace_callback(
            '/\{\{--.*?--\}\}/s',
            fn (array $match): string => str_repeat("\n", substr_count($match[0], "\n")),
            $source,
        );
    }

    /** @return list<string> lane-relative paths of the PHP and Blade files under ROOTS */
    private function laneFiles(): array
    {
        $paths = [];
        foreach (self::ROOTS as $root) {
            $files = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator(base_path($root), FilesystemIterator::SKIP_DOTS),
            );
            foreach ($files as $file) {
                if ($file->isFile() && str_ends_with($file->getFilename(), '.php')) {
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
