<?php

error_reporting(E_ALL);
ini_set('display_errors', 1);
set_time_limit(120);


function getTrace(): string
{

    // Execute the netsh command
    exec('tracert -h 12 8.8.8.8', $output);

    return implode("\n", $output);

}

function areWeOnSFRNetwork(): bool
{

    $trace = getTrace();

    return str_contains($trace, '.rev.sfr.net');

}

$start = microtime(true);

$onSfr = areWeOnSFRNetwork();

//echo "Time taken: " . (microtime(true) - $start) . "\n";

die($onSfr ? 'SUCCESS' : 'FAILED');
