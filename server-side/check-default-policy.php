<?php


function getFirewallSettingsAsArray(): array
{

    // Execute the netsh command
    exec('netsh advfirewall show allprofiles', $output);

    //die(implode("\n", $output));

    // Convert the output to an associative array
    $outputArray = [];
    $currentProfile = '';

    foreach ($output as $line) {
        if (str_contains($line, 'Profile Settings:')) {
            $currentProfile = trim(str_replace('Profile Settings:', '', $line));
        } elseif ($currentProfile !== '' && !empty($line)) {
            list($key, $value) = preg_split('/  +/', $line);
            $outputArray[$currentProfile][trim($key)] = trim($value);
        }
    }

//    // Convert the array to JSON
//    $jsonOutput = json_encode($outputArray, JSON_PRETTY_PRINT);
//
//    // Send the JSON response
//    header('Content-Type: application/json');
//    echo $jsonOutput;

    return $outputArray;
}

function isFirewallLimiterOn(): bool
{

    $firewallSettings = getFirewallSettingsAsArray();

    return
        $firewallSettings['Domain']['Firewall Policy'] === "BlockInbound,BlockOutbound" &&
        $firewallSettings['Private']['Firewall Policy'] === "BlockInbound,BlockOutbound" &&
        $firewallSettings['Public']['Firewall Policy'] === "BlockInbound,BlockOutbound";

}


die(isFirewallLimiterOn() ? 'SUCCESS' : 'FAILED');
