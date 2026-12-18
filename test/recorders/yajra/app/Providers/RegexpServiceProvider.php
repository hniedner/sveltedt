<?php
// SQLite's REGEXP, which it calls as regexp(pattern, value) and does not define: a PCRE match of the pattern, written
// between \x01 delimiters so that no character of a pattern ends it
namespace App\Providers;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\ServiceProvider;

class RegexpServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        $regexp = fn ($pattern, $value): bool => $value !== null
            && preg_match("\x01" . $pattern . "\x01u", (string) $value) === 1;
        $pdo = DB::connection()->getPdo();
        if ($pdo instanceof \Pdo\Sqlite) {
            $pdo->createFunction('REGEXP', $regexp, 2);
        } else {
            $pdo->sqliteCreateFunction('REGEXP', $regexp, 2);
        }
    }
}
