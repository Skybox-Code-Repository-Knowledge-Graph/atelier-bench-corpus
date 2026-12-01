<?php

namespace Tests\Feature;

use FilesystemIterator;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use Tests\TestCase;

/**
 * Recounts the references keys of bench/tasks.json that ask about a function declared at
 * namespace level (issue #223). The count was made by hand; without this test one more call of
 * the function left the verifier and the suite green.
 *
 * The asked name is read from the task (from.symbol) and never written here: this directory is
 * part of what is counted. A site is a line on which a name token of the PHP source is that
 * name, the line asked from excepted; comments, docblocks and string literals are other tokens,
 * so they are never sites, as the references rule of the notes says. In a Blade template a site
 * is a line that holds the name as a whole word outside a Blade comment.
 *
 * Limits, by name: the recount matches the name, not the binding, so a method or a constant of
 * the same name would count; and it reads the directories listed in ROOTS, not vendor, storage,
 * public, fixtures or bench.
 */
class ReferenceCountsTest extends TestCase
{
    private const BY_FUNCTION_NAME = ['refs-format-reference'];

    private const ROOTS = ['app', 'bootstrap', 'config', 'database', 'lang', 'resources', 'routes', 'tests'];

    public function test_every_function_keyed_references_count_follows_the_tree(): void
    {
        $tasks = array_column(
            json_decode((string) file_get_contents(base_path('bench/tasks.json')), true)['tasks'],
            null,
            'id',
        );

        foreach (self::BY_FUNCTION_NAME as $id) {
            $this->assertArrayHasKey($id, $tasks);
            $task = $tasks[$id];
            $counted = array_values(array_diff(
                $this->linesNaming($task['from']['symbol']),
                [$this->lineOf($task['from'])],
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
                $withoutComments = (string) preg_replace_callback(
                    '/\{\{--.*?--\}\}/s',
                    fn (array $match): string => str_repeat("\n", substr_count($match[0], "\n")),
                    $source,
                );
                foreach (explode("\n", $withoutComments) as $index => $line) {
                    if (preg_match('/(?<![A-Za-z0-9_])'.preg_quote($name, '/').'(?![A-Za-z0-9_])/', $line) === 1) {
                        $found[$relative.':'.($index + 1)] = true;
                    }
                }

                continue;
            }
            foreach (token_get_all($source) as $token) {
                if (! is_array($token) || ! in_array($token[0], [T_STRING, T_NAME_QUALIFIED, T_NAME_FULLY_QUALIFIED], true)) {
                    continue;
                }
                $segments = explode('\\', $token[1]);
                if (end($segments) === $name) {
                    $found[$relative.':'.$token[2]] = true;
                }
            }
        }

        return array_keys($found);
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
