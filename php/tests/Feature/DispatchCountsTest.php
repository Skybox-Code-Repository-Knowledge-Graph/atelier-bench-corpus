<?php

namespace Tests\Feature;

use FilesystemIterator;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use Tests\TestCase;

/**
 * Recounts the resolution keys of bench/tasks.json that state a count (issue #223): a call that
 * can reach more than one declaration at run time, where exact_count is the number of
 * declarations and known_sites lists them. The count was made by hand; without this test one
 * more class with a method of that name left the verifier and the suite green.
 *
 * The asked name is read from the task (from.symbol). A site is the line of a method of that name
 * which a class under app/ declares WITH a body; a method of an interface, or an abstract one,
 * ends in a semicolon and answers no call.
 *
 * Limit, by name: the recount matches the method name, not the contract, so a class outside the
 * contract with a method of that name would count (the lane has none).
 */
class DispatchCountsTest extends TestCase
{
    private const BY_METHOD_NAME = ['resolution-calculate-through-binding'];

    public function test_every_counted_resolution_lists_the_methods_that_can_answer_the_call(): void
    {
        $tasks = array_column(
            json_decode((string) file_get_contents(base_path('bench/tasks.json')), true)['tasks'],
            null,
            'id',
        );

        foreach (self::BY_METHOD_NAME as $id) {
            $this->assertArrayHasKey($id, $tasks);
            $task = $tasks[$id];
            $counted = $this->methodsWithBody($task['from']['symbol']);
            $keyed = array_map(fn (array $site): string => $this->lineOf($site), $task['expect']['known_sites']);

            $this->assertSame($this->sorted($keyed), $this->sorted($counted), $id.': known_sites');
            $this->assertCount($task['expect']['exact_count'], $counted, $id.': exact_count');
            $this->assertContains($this->lineOf($task['expect']['candidate']), $counted, $id.': candidate');
        }
    }

    /** @return list<string> `file:line` of every method of that name under app/ that has a body */
    private function methodsWithBody(string $name): array
    {
        $found = [];
        $files = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator(base_path('app'), FilesystemIterator::SKIP_DOTS),
        );
        foreach ($files as $file) {
            if (! $file->isFile() || ! str_ends_with($file->getFilename(), '.php')) {
                continue;
            }
            $relative = ltrim(substr($file->getPathname(), strlen(base_path())), '/');
            $tokens = array_values(array_filter(
                token_get_all((string) file_get_contents($file->getPathname())),
                fn (array|string $token): bool => ! is_array($token) || ! in_array($token[0], [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT], true),
            ));
            foreach ($tokens as $index => $token) {
                $next = $tokens[$index + 1] ?? null;
                if (! is_array($token) || $token[0] !== T_FUNCTION || ! is_array($next) || $next[0] !== T_STRING || $next[1] !== $name) {
                    continue;
                }
                for ($at = $index + 2; isset($tokens[$at]); $at++) {
                    if ($tokens[$at] === ';') {
                        break;
                    }
                    if ($tokens[$at] === '{') {
                        $found[] = $relative.':'.$token[2];
                        break;
                    }
                }
            }
        }

        return $found;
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
