<?php
// The recording's backend (test/recorders/ssp/Containerfile): PHP's built-in server with this file as its router.
// `php server.php load` builds the SQLite table from rows.json (PRD-W3's synthetic rows, written by the recorder);
// `/ssp` answers DataTables' server-side request with ssp.class.php's SSP::simple over it, as DataTables' own
// server-side examples do; `/ssp-broken` passes SSP::simple the examples' MySQL connection details instead, and as the
// image has no MySQL driver for PDO the connection fails and ssp.class.php answers with its error body; every other
// path is not found (the recorder serves the page and the client itself).
require __DIR__ . '/ssp.class.php';

$database = __DIR__ . '/people.sqlite';

if (PHP_SAPI === 'cli' && ($argv[1] ?? '') === 'load') {
    $db = new PDO("sqlite:$database", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $db->exec('CREATE TABLE people (id TEXT PRIMARY KEY, name TEXT, position TEXT, office TEXT, age INTEGER, '
        . 'start TEXT, salary INTEGER)');
    $insert = $db->prepare('INSERT INTO people VALUES (?, ?, ?, ?, ?, ?, ?)');
    $db->beginTransaction();
    foreach (json_decode(file_get_contents(__DIR__ . '/rows.json'), true) as $row) {
        $insert->execute([$row['id'], $row['name'], $row['position'], $row['office'], $row['age'], $row['start'],
            $row['salary']]);
    }
    $db->commit();
    exit(0);
}

// The six columns the page shows, in its order (ssp.class.php reads `order[i][column]` as an index into this list),
// then the row id, which the answer carries for the table's row identity
$columns = [
    ['db' => 'name', 'dt' => 'name'],
    ['db' => 'position', 'dt' => 'position'],
    ['db' => 'office', 'dt' => 'office'],
    ['db' => 'age', 'dt' => 'age'],
    ['db' => 'start', 'dt' => 'start'],
    ['db' => 'salary', 'dt' => 'salary'],
    ['db' => 'id', 'dt' => 'id'],
];

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/ssp' || $path === '/ssp-broken') {
    header('Content-Type: application/json');
    $db = $path === '/ssp'
        ? new PDO("sqlite:$database", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION])
        : ['host' => 'localhost', 'db' => 'people', 'user' => 'people', 'pass' => ''];
    echo json_encode(SSP::simple($_GET, $db, 'people', 'id', $columns));
    return true;
}
http_response_code(404);
return true;
