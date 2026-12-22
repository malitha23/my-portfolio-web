<?php
/**
 * Local Admin API for Portfolio Project & Gallery Management
 * Supports:
 *   - GET  ?action=ping           : Health check for local PHP mode
 *   - GET  ?action=load           : Load assets/data/projects.json
 *   - POST ?action=save_projects  : Save projects array to assets/data/projects.json
 *   - POST ?action=upload         : Upload main card image or multiple gallery screen images
 *   - POST ?action=delete_image   : Delete an uploaded gallery image from assets/img/work/gallery/
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

// Restrict admin write/upload operations to localhost only for safety
$remoteAddr = $_SERVER['REMOTE_ADDR'] ?? '';
$allowedHosts = ['127.0.0.1', '::1', 'localhost'];
if (!in_array($remoteAddr, $allowedHosts, true)) {
    http_response_code(403);
    echo json_encode([
        'success' => false,
        'error' => 'Admin API is restricted to localhost only.'
    ]);
    exit;
}

$rootDir = realpath(__DIR__ . '/..');
if ($rootDir === false) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Could not resolve project root directory.']);
    exit;
}

$projectsFile = $rootDir . DIRECTORY_SEPARATOR . 'assets' . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'projects.json';
$workImgDir = $rootDir . DIRECTORY_SEPARATOR . 'assets' . DIRECTORY_SEPARATOR . 'img' . DIRECTORY_SEPARATOR . 'work';
$galleryBaseDir = $workImgDir . DIRECTORY_SEPARATOR . 'gallery';

$action = $_GET['action'] ?? $_POST['action'] ?? '';

function respond(array $payload, int $status = 200): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

function sanitizeSlug(string $name): string {
    $name = pathinfo($name, PATHINFO_FILENAME);
    $name = strtolower($name);
    $name = preg_replace('/[^a-z0-9]+/', '-', $name);
    $name = trim($name, '-');
    return $name !== '' ? substr($name, 0, 50) : 'screen';
}

function humanCaptionFromFilename(string $filename): string {
    $base = pathinfo($filename, PATHINFO_FILENAME);
    $clean = preg_replace('/[-_]+/', ' ', $base);
    $clean = trim(preg_replace('/\s+/', ' ', $clean));
    return $clean !== '' ? ucwords($clean) : '';
}

switch ($action) {
    case 'ping':
        respond([
            'success' => true,
            'mode' => 'php',
            'projects_exists' => file_exists($projectsFile),
            'writable' => is_writable(dirname($projectsFile))
        ]);
        break;

    case 'load':
        if (!file_exists($projectsFile)) {
            respond(['success' => true, 'projects' => []]);
        }
        $raw = file_get_contents($projectsFile);
        if ($raw === false) {
            respond(['success' => false, 'error' => 'Failed to read projects.json'], 500);
        }
        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            respond(['success' => false, 'error' => 'projects.json does not contain a valid JSON array.'], 500);
        }
        respond(['success' => true, 'projects' => $decoded]);
        break;

    case 'save_projects':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            respond(['success' => false, 'error' => 'Method not allowed'], 405);
        }
        $body = file_get_contents('php://input');
        $payload = json_decode($body, true);
        if (!is_array($payload)) {
            respond(['success' => false, 'error' => 'Invalid JSON payload.'], 400);
        }

        $isList = ($payload === []) || (array_keys($payload) === range(0, count($payload) - 1));
        $projects = array_key_exists('projects', $payload) && is_array($payload['projects'])
            ? $payload['projects']
            : ($isList ? $payload : null);

        if ($projects === null) {
            respond(['success' => false, 'error' => 'Expected an array of projects.'], 400);
        }

        $dataDir = dirname($projectsFile);
        if (!is_dir($dataDir) && !mkdir($dataDir, 0775, true)) {
            respond(['success' => false, 'error' => 'Failed to create data directory.'], 500);
        }

        $jsonOut = json_encode($projects, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        if ($jsonOut === false) {
            respond(['success' => false, 'error' => 'Failed to encode JSON.'], 500);
        }

        $tmpFile = $projectsFile . '.tmp';
        if (file_put_contents($tmpFile, $jsonOut, LOCK_EX) === false) {
            respond(['success' => false, 'error' => 'Failed to write temporary projects file.'], 500);
        }
        if (!@rename($tmpFile, $projectsFile)) {
            // Fallback on Windows if target is briefly locked
            if (file_put_contents($projectsFile, $jsonOut, LOCK_EX) === false) {
                @unlink($tmpFile);
                respond(['success' => false, 'error' => 'Failed to update projects.json.'], 500);
            }
            @unlink($tmpFile);
        }

        respond([
            'success' => true,
            'count' => count($projects),
            'message' => 'Saved to assets/data/projects.json'
        ]);
        break;

    case 'upload':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            respond(['success' => false, 'error' => 'Method not allowed'], 405);
        }

        $uploadType = $_POST['type'] ?? 'gallery'; // 'main' or 'gallery'
        $projectIdRaw = $_POST['project_id'] ?? 'general';
        $projectId = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$projectIdRaw);
        if ($projectId === '') {
            $projectId = 'general';
        }

        if ($uploadType === 'main') {
            $targetDir = $workImgDir;
            $relativePrefix = 'assets/img/work/';
        } else {
            $targetDir = $galleryBaseDir . DIRECTORY_SEPARATOR . 'project-' . $projectId;
            $relativePrefix = 'assets/img/work/gallery/project-' . $projectId . '/';
        }

        if (!is_dir($targetDir) && !mkdir($targetDir, 0775, true)) {
            respond(['success' => false, 'error' => 'Failed to create upload directory.'], 500);
        }

        // Normalize single or multiple uploaded files from 'files' or 'file'
        $filesToProcess = [];
        if (isset($_FILES['files'])) {
            $f = $_FILES['files'];
            if (is_array($f['name'])) {
                $count = count($f['name']);
                for ($i = 0; $i < $count; $i++) {
                    $filesToProcess[] = [
                        'name' => $f['name'][$i],
                        'type' => $f['type'][$i],
                        'tmp_name' => $f['tmp_name'][$i],
                        'error' => $f['error'][$i],
                        'size' => $f['size'][$i],
                    ];
                }
            } else {
                $filesToProcess[] = $f;
            }
        } elseif (isset($_FILES['file'])) {
            $filesToProcess[] = $_FILES['file'];
        }

        if (empty($filesToProcess)) {
            respond(['success' => false, 'error' => 'No image files received.'], 400);
        }

        $allowedImageMimeToExt = [
            'image/png' => 'png',
            'image/jpeg' => 'jpg',
            'image/webp' => 'webp',
            'image/gif' => 'gif',
        ];
        $allowedVideoExtToMime = [
            'mp4' => 'video/mp4',
            'webm' => 'video/webm',
            'mov' => 'video/quicktime',
            'ogg' => 'video/ogg',
            'm4v' => 'video/x-m4v',
        ];
        $maxImageSize = 10 * 1024 * 1024; // 10MB per image
        $maxVideoSize = 60 * 1024 * 1024; // 60MB per local video

        $uploaded = [];
        $errors = [];

        foreach ($filesToProcess as $file) {
            $origName = $file['name'] ?? 'media';
            if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
                $errors[] = "{$origName}: Upload error code " . ($file['error'] ?? 'unknown');
                continue;
            }

            $tmpPath = $file['tmp_name'];
            $origExt = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
            $isVideoUpload = ($uploadType === 'video') || isset($allowedVideoExtToMime[$origExt]);

            if ($isVideoUpload) {
                if (!isset($allowedVideoExtToMime[$origExt])) {
                    $errors[] = "{$origName}: Unsupported video format. Use MP4, WEBM, MOV, or OGG.";
                    continue;
                }
                if (($file['size'] ?? 0) > $maxVideoSize) {
                    $errors[] = "{$origName}: Exceeds 60MB video size limit. Use a Google Drive or YouTube link for larger recordings.";
                    continue;
                }

                $finfo = function_exists('finfo_open') ? finfo_open(FILEINFO_MIME_TYPE) : false;
                $detectedMime = $finfo ? strtolower((string)finfo_file($finfo, $tmpPath)) : '';
                if ($finfo) {
                    finfo_close($finfo);
                }
                if ($detectedMime !== '' && strpos($detectedMime, 'video/') !== 0 && $detectedMime !== 'application/octet-stream') {
                    $errors[] = "{$origName}: File does not appear to be a valid video ({$detectedMime}).";
                    continue;
                }

                $ext = $origExt;
                $slug = sanitizeSlug($origName);
                $uniqueSuffix = date('YmdHis') . '-' . substr(bin2hex(random_bytes(3)), 0, 6);
                $finalName = $slug . '-' . $uniqueSuffix . '.' . $ext;
                $destPath = $targetDir . DIRECTORY_SEPARATOR . $finalName;

                if (!move_uploaded_file($tmpPath, $destPath)) {
                    $errors[] = "{$origName}: Failed to move uploaded video.";
                    continue;
                }

                $uploaded[] = [
                    'type' => 'video',
                    'src' => $relativePrefix . $finalName,
                    'caption' => humanCaptionFromFilename($origName),
                    'originalName' => $origName,
                ];
                continue;
            }

            if (($file['size'] ?? 0) > $maxImageSize) {
                $errors[] = "{$origName}: Exceeds 10MB size limit.";
                continue;
            }

            $imgInfo = @getimagesize($tmpPath);
            if ($imgInfo === false || empty($imgInfo['mime'])) {
                $errors[] = "{$origName}: Invalid image file.";
                continue;
            }
            $mime = strtolower($imgInfo['mime']);
            if (!isset($allowedImageMimeToExt[$mime])) {
                $errors[] = "{$origName}: Unsupported image type ({$mime}). Use PNG, JPG, WEBP, or GIF.";
                continue;
            }

            $ext = $allowedImageMimeToExt[$mime];
            $slug = sanitizeSlug($origName);
            $uniqueSuffix = date('YmdHis') . '-' . substr(bin2hex(random_bytes(3)), 0, 6);
            $finalName = $slug . '-' . $uniqueSuffix . '.' . $ext;
            $destPath = $targetDir . DIRECTORY_SEPARATOR . $finalName;

            if (!move_uploaded_file($tmpPath, $destPath)) {
                $errors[] = "{$origName}: Failed to move uploaded file.";
                continue;
            }

            $uploaded[] = [
                'type' => 'image',
                'src' => $relativePrefix . $finalName,
                'caption' => humanCaptionFromFilename($origName),
                'originalName' => $origName,
                'width' => $imgInfo[0] ?? null,
                'height' => $imgInfo[1] ?? null,
            ];
        }

        if (empty($uploaded) && !empty($errors)) {
            respond([
                'success' => false,
                'error' => implode(' | ', $errors),
                'errors' => $errors
            ], 400);
        }

        respond([
            'success' => true,
            'uploaded' => $uploaded,
            'errors' => $errors
        ]);
        break;

    case 'delete_image':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            respond(['success' => false, 'error' => 'Method not allowed'], 405);
        }
        $body = file_get_contents('php://input');
        $payload = json_decode($body, true);
        $relPath = is_array($payload) ? trim((string)($payload['path'] ?? '')) : '';

        if ($relPath === '' || strpos($relPath, '..') !== false) {
            respond(['success' => false, 'error' => 'Invalid file path.'], 400);
        }

        // Only allow deleting files inside assets/img/work/gallery/
        $normalizedRel = str_replace('\\', '/', ltrim($relPath, '/'));
        if (strpos($normalizedRel, 'assets/img/work/gallery/') !== 0) {
            respond(['success' => false, 'error' => 'Only gallery images can be deleted via API.'], 400);
        }

        $galleryReal = realpath($galleryBaseDir);
        $targetReal = realpath($rootDir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $normalizedRel));

        if ($galleryReal === false || $targetReal === false) {
            respond(['success' => true, 'deleted' => false, 'message' => 'File already removed or not found.']);
        }

        // Verify target is strictly inside gallery directory
        if (strpos($targetReal, $galleryReal . DIRECTORY_SEPARATOR) !== 0 || !is_file($targetReal)) {
            respond(['success' => false, 'error' => 'Path outside allowed gallery directory.'], 403);
        }

        $deleted = @unlink($targetReal);
        respond([
            'success' => $deleted,
            'deleted' => $deleted,
            'message' => $deleted ? 'Image deleted from disk.' : 'Could not delete image file.'
        ]);
        break;

    default:
        respond(['success' => false, 'error' => 'Unknown action.'], 400);
}
