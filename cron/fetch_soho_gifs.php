<?php
/**
 * SOHO movie files are no longer cached.
 * The card shows the latest still from each channel instead of the multi-day GIF,
 * whose first frame is the oldest image in the loop.
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('SOHO movie cache retired. Latest stills are refreshed by the SOHO image job.');
