<?php

session_start();
// $php_log = fopen("php.log", 'w') or die("can't open file");
// fwrite($php_log, "Log file\n");
// ini_set('display_errors', 1);
// ini_set('display_startup_errors', 1);
// error_reporting(E_ALL);
if (!array_key_exists('title', $_POST)) {
    exit("Need a POST value.");
}

// Make a folder for this user
$path = str_replace(":", "_", "sessions/" . $_SERVER['REMOTE_ADDR'] . "-" . session_id()) ; // prevent the automatic substitution of : by / on Mac OS X (IPV6 syntax)
file_exists($path) or mkdir($path) or die('{"err": "PHP: Failed to create user folder."}');
chdir($path);

// Double-check js validation
$title = preg_replace("/[^- _a-zA-Z0-9.]/","",$_POST['title']);
$title = preg_replace("/^ *$/","Sans titre",$title);
$title = preg_replace("/\.mcd$/","",$title);

// Load administrator-approved library directories; the default is always available.
$default_library = 'https://mocodo.net/web/lib';
$allowed_libraries = [$default_library];
$allowlist_path = __DIR__ . '/lib_allowlist.txt';
foreach (@file($allowlist_path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $entry) {
	$entry = trim($entry);
	if ($entry !== '' && $entry[0] !== '#') {
		$allowed_libraries[] = rtrim($entry, '/');
	}
}

// Use the requested library only if it is approved; otherwise use the default.
$requested_library = $_POST['lib'] ?? '';
$requested_library = is_string($requested_library) ? rtrim($requested_library, '/') : '';
$libraries = in_array($requested_library, $allowed_libraries, true)
	? array_unique([$requested_library, $default_library])
	: [$default_library];

// Verify TLS certificates and prevent redirects from bypassing the allowlist.
$context = stream_context_create([
	'http' => [
		'follow_location' => 0,
		'timeout' => 5,
	],
	'ssl' => [
		'verify_peer' => true,
		'verify_peer_name' => true,
	],
]);

// Try the approved library first; if the file is not found, try mocodo.net.
$contents = '';
foreach ($libraries as $library) {
	$mcd_url = $library . '/' . rawurlencode($title) . '.mcd';
	$result = @file_get_contents($mcd_url, false, $context);
	if ($result !== false && $result !== '') {
		$contents = $result;
		break;
	}
}

echo $contents;
?>
