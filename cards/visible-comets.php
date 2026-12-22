<?php
/**
 * Visible Comets Card Content
 * This file contains the card body content for the Visible Comets card
 */
?>
<style>
.comet-card {
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}
.comet-image-container {
    transition: all 0.3s ease;
}
.comet-image-container:hover {
    opacity: 0.9;
    transform: scale(1.02);
}
</style>
<div id="visible-comets-list">
    <div class="text-center text-muted py-4">
        <i class="fas fa-spinner fa-spin"></i> Loading visible comets...
    </div>
</div>

