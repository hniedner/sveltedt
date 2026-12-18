<?php
// /api/people answers DataTables' server-side request with yajra's DataTables::of over the people table, as yajra's
// documentation shows for the query builder; /api/people-broken does the same over a table the database does not
// have, so yajra answers with its error body (`datatables.error`, set in the Containerfile); /api/versions answers
// the version of each package composer resolved at build time, by name
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Yajra\DataTables\Facades\DataTables;

Route::get('/people', fn () => DataTables::of(DB::table('people'))->toJson());
Route::get('/people-broken', fn () => DataTables::of(DB::table('staff'))->toJson());
Route::get('/versions', fn () => collect(json_decode(file_get_contents(base_path('versions.json')), true)['locked'])
    ->pluck('version', 'name'));
