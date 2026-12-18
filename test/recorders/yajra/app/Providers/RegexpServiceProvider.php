<?php
// SQLite's REGEXP, which it calls as regexp(pattern, value) and does not define: a PCRE match of the pattern, written
// between \x01 delimiters, a character the recorded patterns do not hold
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
        // PHP 8.4's SQLite connection class has createFunction; a plain PDO, its older sqliteCreateFunction
        if ($pdo instanceof \Pdo\Sqlite) {
            $pdo->createFunction('REGEXP', $regexp, 2);
        } else {
            $pdo->sqliteCreateFunction('REGEXP', $regexp, 2);
        }
    }
}
