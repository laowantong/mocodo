<?php
require __DIR__ . '/common.php';
session_start();

// $php_log = fopen("php.log", 'w') or die("can't open file");

if (!array_key_exists('text', $_POST)) {
    exit("Need a POST value.");
}

// Make a folder for this user
$path = str_replace(":", "_", "sessions/" . $_SERVER['REMOTE_ADDR'] . "-" . session_id()) ; // prevent the automatic substitution of : by / on Mac OS X (IPV6 syntax)
file_exists($path) or mkdir($path) or die('{"err": "PHP: Failed to create user folder."}');
chdir($path);

// Create the MCD text file
$title = preg_replace("/[^- _a-zA-Z0-9.]/","",$_POST['title'] ?? ''); # double-check js validation
$title = preg_replace("/^ *$/","Sans titre",$title); # double-check js validation
$_POST['input'] = "{$title}.mcd";
$chan = fopen($_POST['input'], 'w') or die('{"err": "PHP: Can\'t open MCD file."}');
$_POST['text'] = str_replace('"','',$_POST['text']); # double-check js validation
$_POST['text'] = str_replace('`','',$_POST['text']); # double-check js validation
$_POST['text'] = str_replace("\\'","'",$_POST['text']); # disable http://en.wikipedia.org/wiki/Magic_quotes
fwrite($chan, $_POST['text']);
fclose($chan);

// Prepare the contents of the options file
unset($_POST['text']);
unset($_POST['state']);
$_POST['language'] = 'fr';
$_POST['encodings'] = array("utf8");
$_POST['title'] = $title;

// Write it
$chan = fopen("params.json", 'w') or die('{"err": "PHP: Can\'t open \'params.json\' file."}');
fwrite($chan, json_encode(mocodo_params_from_post($_POST)));
fclose($chan);

// Launch the script

if (is_local_request()) {
    $mocodo = escapeshellarg(dirname(__DIR__) . "/.venv/bin/mocodo");
  } else {
    $mocodo = "~/.local/bin/mocodo";
};
// Only rewriting operations (no leading "-") and the optional "--seed=N" are allowed.
$tokens = preg_split('/\s+/', trim($_POST['args'] ?? ''), -1, PREG_SPLIT_NO_EMPTY);
if (!$tokens) {
    die('{"err": "PHP: Missing arguments."}');
}
foreach ($tokens as $token) {
    if (!preg_match('/^(--seed=[0-9]+|[A-Za-z0-9_][^\s\'"`$\\\\;&|<>(){}\[\]!#~]*)$/', $token)) {
        die('{"err": "PHP: Invalid argument."}');
    }
}
$command_line = "{$mocodo} -t " . implode(" ", array_map('escapeshellarg', $tokens)) . " 2>&1";


// Execute the command and test the exit code.
// If it is not 0, return an array with a key "err" and the error message.

$out = array();
exec($command_line, $out, $exitCode);
if ($exitCode) {
    echo json_encode(array("err" => implode("\n", $out)));
    exit();
}

// Otherwise, retrieve the updated input file and return it
// in an array with a key "text".

$chan = fopen($_POST['input'], 'r') or die('{"err": "PHP: Can\'t open MCD file."}');
$contents = fread($chan, filesize($_POST['input']));

echo json_encode(array("text" => $contents));

?>