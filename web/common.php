<?php
// Loopback peers only: unlike Host or Referer, REMOTE_ADDR cannot be forged by a remote client.
function is_local_request(): bool {
    return in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
}
