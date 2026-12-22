<?php
/**
 * Migration Script: Add EIDA GFZ support fields to earthquakes table
 * Adds magnitude_type and source fields to support multiple data sources
 * 
 * Usage: php cron/migrate_earthquake_eida_fields.php
 */

require_once __DIR__ . '/../includes/functions.php';

echo "=== Earthquake Table Migration ===\n";
echo "Adding EIDA GFZ support fields...\n\n";

$db = getDB();

try {
    // Check if magnitude_type column exists
    $stmt = $db->query("SHOW COLUMNS FROM earthquakes LIKE 'magnitude_type'");
    $has_magnitude_type = $stmt->rowCount() > 0;
    
    if (!$has_magnitude_type) {
        echo "Adding magnitude_type column...\n";
        $db->exec("
            ALTER TABLE earthquakes 
            ADD COLUMN magnitude_type VARCHAR(10) NULL AFTER magnitude
        ");
        echo "✓ Added magnitude_type column\n\n";
    } else {
        echo "✓ magnitude_type column already exists\n\n";
    }
    
    // Check if source column exists
    $stmt = $db->query("SHOW COLUMNS FROM earthquakes LIKE 'source'");
    $has_source = $stmt->rowCount() > 0;
    
    if (!$has_source) {
        echo "Adding source column...\n";
        $db->exec("
            ALTER TABLE earthquakes 
            ADD COLUMN source VARCHAR(50) DEFAULT 'usgs' AFTER usgs_event_id
        ");
        echo "✓ Added source column\n\n";
    } else {
        echo "✓ source column already exists\n\n";
    }
    
    // Check for magnitude_type index
    $stmt = $db->query("SHOW INDEXES FROM earthquakes WHERE Key_name = 'idx_magnitude_type'");
    $has_magnitude_type_idx = $stmt->rowCount() > 0;
    
    if (!$has_magnitude_type_idx) {
        echo "Adding magnitude_type index...\n";
        $db->exec("ALTER TABLE earthquakes ADD INDEX idx_magnitude_type (magnitude_type)");
        echo "✓ Added magnitude_type index\n\n";
    } else {
        echo "✓ magnitude_type index already exists\n\n";
    }
    
    // Check for source index
    $stmt = $db->query("SHOW INDEXES FROM earthquakes WHERE Key_name = 'idx_source'");
    $has_source_idx = $stmt->rowCount() > 0;
    
    if (!$has_source_idx) {
        echo "Adding source index...\n";
        $db->exec("ALTER TABLE earthquakes ADD INDEX idx_source (source)");
        echo "✓ Added source index\n\n";
    } else {
        echo "✓ source index already exists\n\n";
    }
    
    // Check for existing unique constraint on usgs_event_id
    $stmt = $db->query("SHOW INDEXES FROM earthquakes WHERE Column_name = 'usgs_event_id' AND Non_unique = 0");
    $unique_constraints = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    $has_old_unique = false;
    $has_new_composite = false;
    
    foreach ($unique_constraints as $constraint) {
        if ($constraint['Key_name'] == 'usgs_event_id') {
            $has_old_unique = true;
        }
        if ($constraint['Key_name'] == 'idx_source_event_id') {
            $has_new_composite = true;
        }
    }
    
    if ($has_old_unique && !$has_new_composite) {
        echo "Modifying unique constraint to allow multiple sources...\n";
        echo "  Dropping old unique constraint on usgs_event_id...\n";
        $db->exec("ALTER TABLE earthquakes DROP INDEX usgs_event_id");
        echo "  ✓ Dropped old unique constraint\n";
        
        echo "  Adding composite unique constraint on (source, usgs_event_id)...\n";
        $db->exec("ALTER TABLE earthquakes ADD UNIQUE INDEX idx_source_event_id (source, usgs_event_id)");
        echo "  ✓ Added composite unique constraint\n\n";
    } else if ($has_new_composite) {
        echo "✓ Composite unique constraint already exists\n\n";
    } else {
        // No unique constraint exists, add the composite one
        echo "Adding composite unique constraint on (source, usgs_event_id)...\n";
        $db->exec("ALTER TABLE earthquakes ADD UNIQUE INDEX idx_source_event_id (source, usgs_event_id)");
        echo "✓ Added composite unique constraint\n\n";
    }
    
    // Update existing records to have source = 'usgs' if NULL
    echo "Updating existing records...\n";
    $stmt = $db->query("UPDATE earthquakes SET source = 'usgs' WHERE source IS NULL OR source = ''");
    $updated = $stmt->rowCount();
    echo "✓ Updated $updated existing records to source = 'usgs'\n\n";
    
    // Verify the changes
    echo "Verifying table structure...\n";
    $stmt = $db->query("DESCRIBE earthquakes");
    $columns = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    $column_names = array_column($columns, 'Field');
    
    $expected_columns = ['magnitude_type', 'source'];
    foreach ($expected_columns as $col) {
        if (in_array($col, $column_names)) {
            echo "✓ Column '$col' exists\n";
        } else {
            echo "✗ Column '$col' MISSING\n";
        }
    }
    
    echo "\n=== Migration Complete ===\n";
    
} catch (PDOException $e) {
    echo "\n=== ERROR ===\n";
    echo "Database error: " . $e->getMessage() . "\n";
    exit(1);
} catch (Exception $e) {
    echo "\n=== ERROR ===\n";
    echo "Error: " . $e->getMessage() . "\n";
    exit(1);
}

echo "\nDone!\n";

