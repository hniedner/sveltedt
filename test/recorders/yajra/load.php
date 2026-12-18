<?php
// Builds the people table from rows.json (PRD-W3's synthetic rows, written by test/recorders/rows.ts) at build time
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

require __DIR__ . '/vendor/autoload.php';
// The database file first: the application's REGEXP provider opens it while the application boots
touch(getenv('DB_DATABASE'));
$app = require __DIR__ . '/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

Schema::create('people', function (Blueprint $table): void {
    $table->string('id')->primary();
    $table->string('name');
    $table->string('position');
    $table->string('office');
    $table->integer('age');
    $table->date('start');
    $table->integer('salary');
});
foreach (array_chunk(json_decode(file_get_contents(__DIR__ . '/rows.json'), true), 100) as $rows) {
    DB::table('people')->insert($rows);
}
