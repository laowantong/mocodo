<?php
// Loopback peers only: unlike Host or Referer, REMOTE_ADDR cannot be forged by a remote client.
function is_local_request(): bool {
    return in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
}

// Filter the client-supplied keys written to params.json (e.g. never "output_dir").
// To add a form option that Mocodo must receive, add its name to "allowed" in allowed_params.json.
// A form field that is only used by the PHP scripts goes to "ignored" (or "ignored_prefixes").
// Any other key is dropped and reported in the PHP error log.
function mocodo_params_from_post(array $post): array {
    $config = json_decode(file_get_contents(__DIR__ . '/allowed_params.json'), true);
    $prefixes = '/^(' . implode('|', $config['ignored_prefixes']) . ')\d+$/';
    $params = [];
    foreach ($post as $key => $value) {
        if (in_array($key, $config['allowed'], true)) {
            if (is_string($value) || $key === 'encodings') {
                $params[$key] = $value;
            }
        } elseif (!in_array($key, $config['ignored'], true) && !preg_match($prefixes, (string)$key)) {
            error_log("mocodo: unexpected POST key dropped from params.json: " . substr((string)$key, 0, 100));
        }
    }
    return $params;
}
