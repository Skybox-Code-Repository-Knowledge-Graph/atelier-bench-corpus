<?php

namespace Tests\Feature;

use App\Bench\Exporters\CsvExporter;
use App\Models\Part;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Mockery\MockInterface;
use Tests\TestCase;

/**
 * The shared command names (export-report, recalculate-inventory) are commands of their own in
 * routes/console.php, each handing its input to this lane's atelier:* spelling.
 */
class SharedCommandNamesTest extends TestCase
{
    use RefreshDatabase;

    public function test_shared_names_are_commands_of_their_own(): void
    {
        $all = Artisan::all();
        foreach (['export-report', 'recalculate-inventory', 'atelier:export-report', 'atelier:recalculate-inventory'] as $name) {
            $this->assertArrayHasKey($name, $all);
            $this->assertSame($name, $all[$name]->getName());
        }
        $this->assertNotSame($all['export-report'], $all['atelier:export-report']);
        $this->assertNotSame($all['recalculate-inventory'], $all['atelier:recalculate-inventory']);
    }

    public function test_export_report_renders_what_the_lane_command_renders(): void
    {
        $this->assertSame(0, Artisan::call('atelier:export-report', ['report' => 'cash-flow', 'exporter' => 'json']));
        $lane = $this->withoutTimestamp(Artisan::output());
        $this->assertSame(0, Artisan::call('export-report', ['report' => 'cash-flow', 'exporter' => 'json']));
        $shared = $this->withoutTimestamp(Artisan::output());

        $this->assertStringContainsString('primary=', $shared);
        $this->assertSame($lane, $shared);
    }

    /**
     * Every exporter of the lane renders the same key=value lines, so the output of `csv` is the
     * output of `json` and the test above cannot tell whether the exporter argument was forwarded
     * at all. A marked stand-in for the csv exporter can: it is what the container hands out for
     * that name, and only a command that passes the argument on reaches it.
     */
    public function test_export_report_forwards_the_exporter_it_is_given(): void
    {
        $this->mock(CsvExporter::class, function (MockInterface $mock): void {
            $mock->shouldReceive('export')->andReturn('rendered-by-the-csv-exporter');
        });

        foreach (['atelier:export-report', 'export-report'] as $command) {
            $this->assertSame(0, Artisan::call($command, ['report' => 'cash-flow', 'exporter' => 'csv']), $command);
            $this->assertStringContainsString('rendered-by-the-csv-exporter', Artisan::output(), $command);

            $this->assertSame(0, Artisan::call($command, ['report' => 'cash-flow', 'exporter' => 'json']), $command);
            $this->assertStringNotContainsString('rendered-by-the-csv-exporter', Artisan::output(), $command);
        }
    }

    public function test_export_report_passes_a_failure_through(): void
    {
        $this->artisan('export-report', ['report' => 'nope'])->assertExitCode(1);
        $this->artisan('export-report', ['report' => 'cash-flow', 'exporter' => 'nope'])->assertExitCode(1);
    }

    public function test_recalculate_inventory_counts_the_seeded_parts(): void
    {
        $this->seed();
        $parts = Part::count();
        $this->assertGreaterThan(0, $parts);

        $this->artisan('recalculate-inventory', ['--restock' => 5])
            ->expectsOutputToContain("Recalculated stock for {$parts} parts.")
            ->assertExitCode(0);

        // The forwarded level reaches the job: every part's stock is exactly max(5 - consumed, 0),
        // consumed summed from the pivot table (not through Part::consumedQuantity()).
        $this->assertExactStock(5);
        $this->artisan('recalculate-inventory', ['--restock' => 500])->assertExitCode(0);
        $this->assertExactStock(500);
    }

    private function assertExactStock(int $level): void
    {
        $checked = 0;
        foreach (Part::query()->get() as $part) {
            $consumed = (int) DB::table('part_repair_order')->where('part_id', $part->id)->sum('quantity');
            $this->assertSame(max($level - $consumed, 0), (int) $part->stock, "part {$part->id} at level {$level}");
            $checked++;
        }
        $this->assertGreaterThan(0, $checked);
    }
    private function withoutTimestamp(string $output): string
    {
        return (string) preg_replace('/^at=\d+$/m', 'at=', $output);
    }
}
