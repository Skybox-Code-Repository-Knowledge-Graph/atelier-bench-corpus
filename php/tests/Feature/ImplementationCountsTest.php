<?php

namespace Tests\Feature;

use ReflectionClass;
use Tests\TestCase;

/**
 * Recounts the implementation and cardinality keys of bench/tasks.json from the classes the lane
 * declares (issue #223). The counts were made by hand and re-checked once by a script; no
 * committed test compared them with the code, so one more report class left the verifier and the
 * suite green.
 *
 * For every such task that starts on a class or an interface: each class-like declared under
 * app/ and database/ is loaded through the autoloader and tested with is_subclass_of. A concrete
 * class is counted and must be listed under implementations; an abstract class or an interface
 * must be listed under optional_sites; nothing else may be listed in either.
 *
 * Not recounted here, by name: card-rule-contract (its count adds rule values that are not
 * classes) and impl-trait-abstract (it starts on a method of a trait, and a trait is not a type
 * is_subclass_of can test).
 */
class ImplementationCountsTest extends TestCase
{
    private const NOT_CLASS_KEYED = ['card-rule-contract', 'impl-trait-abstract'];

    public function test_every_class_keyed_implementation_count_follows_the_tree(): void
    {
        $tasks = array_values(array_filter(
            json_decode((string) file_get_contents(base_path('bench/tasks.json')), true)['tasks'],
            fn (array $task): bool => in_array($task['surface'], ['implementation', 'cardinality'], true)
                && isset($task['expect']['implementations'])
                && ! in_array($task['id'], self::NOT_CLASS_KEYED, true),
        ));
        $this->assertGreaterThan(0, count($tasks));
        $declared = $this->declaredClassLikes();

        foreach ($tasks as $task) {
            $contract = array_search($task['from']['file'], $declared, true);
            $this->assertIsString($contract, $task['id'].': the from file declares no class-like');

            $concrete = [];
            $bases = [];
            foreach ($declared as $name => $file) {
                if (! is_subclass_of($name, $contract)) {
                    continue;
                }
                $reflection = new ReflectionClass($name);
                if ($reflection->isInterface() || $reflection->isAbstract()) {
                    $bases[] = $file;
                } else {
                    $concrete[] = $file;
                }
            }

            $this->assertSame($this->sorted($concrete), $this->sorted(array_column($task['expect']['implementations'], 'file')), $task['id'].': implementations');
            $this->assertCount($task['expect']['exact_count'], $concrete, $task['id'].': exact_count');
            $this->assertSame($this->sorted($bases), $this->sorted(array_column($task['expect']['optional_sites'] ?? [], 'file')), $task['id'].': optional_sites');
        }
    }

    /**
     * Every class, interface and enum the lane declares under app/ and database/, name => file.
     * A file that declares two is listed under the first, which is the one its path names.
     *
     * @return array<string, string>
     */
    private function declaredClassLikes(): array
    {
        $declared = [];
        foreach (['app', 'database'] as $root) {
            $files = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(base_path($root), \FilesystemIterator::SKIP_DOTS));
            foreach ($files as $file) {
                if ($file->getExtension() !== 'php') {
                    continue;
                }
                $source = (string) file_get_contents($file->getPathname());
                if (preg_match('/^namespace\s+([\w\\\\]+);/m', $source, $namespace) !== 1
                    || preg_match('/^(?:abstract\s+|final\s+|readonly\s+)*(?:class|interface|enum)\s+(\w+)/m', $source, $name) !== 1) {
                    continue;
                }
                $qualified = $namespace[1].'\\'.$name[1];
                if (class_exists($qualified) || interface_exists($qualified)) {
                    $declared[$qualified] = str_replace('\\', '/', substr($file->getPathname(), strlen(base_path()) + 1));
                }
            }
        }

        return $declared;
    }

    /**
     * @param  list<string>  $files
     * @return list<string>
     */
    private function sorted(array $files): array
    {
        sort($files);

        return $files;
    }
}
