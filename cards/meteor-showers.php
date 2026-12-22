<?php
/**
 * Meteor Showers Card Content
 * Lists major meteor showers with viewing details for telescope users
 */
?>
<div class="meteor-showers-container" style="padding: 1.5rem;">
    <div class="row">
        <!-- Filter/Search Section -->
        <div class="col-12 mb-4">
            <div class="input-group">
                <span class="input-group-text"><i class="fas fa-search"></i></span>
                <input type="text" id="meteor-search" class="form-control" placeholder="Search meteor showers...">
                <select id="meteor-filter" class="form-select" style="max-width: 200px;">
                    <option value="all">All Showers</option>
                    <option value="upcoming">Upcoming</option>
                    <option value="active">Currently Active</option>
                    <option value="major">Major Showers</option>
                </select>
            </div>
        </div>
        
        <!-- Meteor Showers List -->
        <div class="col-12">
            <div id="meteor-showers-list" class="meteor-showers-list">
                <div class="text-center text-muted py-5">
                    <i class="fas fa-spinner fa-spin fa-2x mb-3"></i>
                    <p>Loading meteor shower data...</p>
                </div>
            </div>
        </div>
    </div>
</div>

<style>
    .meteor-showers-container {
        min-height: 600px;
    }
    
    .meteor-showers-list {
        display: grid;
        gap: 1rem;
    }
    
    .meteor-shower-card {
        background: var(--bg-card, #1a2b40);
        border: 1px solid var(--border-color, #334155);
        border-radius: 8px;
        padding: 1.25rem;
        transition: all 0.3s ease;
        cursor: pointer;
    }
    
    [data-theme="dark"] .meteor-shower-card {
        background: rgba(255, 255, 255, 0.05);
        border-color: rgba(255, 255, 255, 0.1);
    }
    
    [data-theme="light"] .meteor-shower-card {
        background: var(--bg-card, #ffffff);
        border-color: var(--border-color, #e2e8f0);
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    }
    
    .meteor-shower-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
    }
    
    [data-theme="dark"] .meteor-shower-card:hover {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 152, 0, 0.4);
    }
    
    [data-theme="light"] .meteor-shower-card:hover {
        background: var(--bg-light, #f8fafc);
        border-color: var(--primary-color, #8b6914);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    }
    
    .meteor-shower-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        margin-bottom: 1rem;
    }
    
    .meteor-shower-name {
        font-size: 1.25rem;
        font-weight: 600;
        color: var(--text-primary, #e2e8f0);
        margin: 0;
    }
    
    .meteor-shower-badge {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.375rem 0.75rem;
        border-radius: 20px;
        font-size: 0.85rem;
        font-weight: 500;
    }
    
    .badge-active {
        background: linear-gradient(135deg, #4caf50 0%, #388e3c 100%);
        color: #fff;
    }
    
    .badge-upcoming {
        background: linear-gradient(135deg, #2196f3 0%, #1976d2 100%);
        color: #fff;
    }
    
    .badge-past {
        background: var(--bg-light, #1a2b40);
        color: var(--text-muted, #94a3b8);
    }
    
    [data-theme="dark"] .badge-past {
        background: rgba(255, 255, 255, 0.1);
        color: rgba(255, 255, 255, 0.6);
    }
    
    [data-theme="light"] .badge-past {
        background: var(--bg-light, #f8fafc);
        color: var(--text-muted, #64748b);
    }
    
    .meteor-shower-details {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 1rem;
        margin-bottom: 1rem;
    }
    
    .meteor-detail-item {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }
    
    .meteor-detail-label {
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--text-muted, #94a3b8);
        font-weight: 500;
    }
    
    .meteor-detail-value {
        font-size: 1rem;
        color: var(--text-primary, #e2e8f0);
        font-weight: 600;
    }
    
    .meteor-detail-value.highlight {
        color: var(--primary-color, #e29f2d);
    }
    
    [data-theme="light"] .meteor-detail-value.highlight {
        color: var(--primary-color, #8b6914);
    }
    
    .meteor-viewing-info {
        background: var(--bg-light, #1a2b40);
        border-left: 3px solid var(--primary-color, #e29f2d);
        padding: 1rem;
        border-radius: 4px;
        margin-top: 1rem;
    }
    
    [data-theme="dark"] .meteor-viewing-info {
        background: rgba(0, 0, 0, 0.3);
        border-left-color: #ff9800;
    }
    
    [data-theme="light"] .meteor-viewing-info {
        background: var(--bg-light, #f8fafc);
        border-left-color: var(--primary-color, #8b6914);
    }
    
    .meteor-viewing-title {
        font-size: 0.9rem;
        font-weight: 600;
        color: var(--primary-color, #e29f2d);
        text-transform: uppercase;
        letter-spacing: 0.5px;
        margin-bottom: 0.75rem;
    }
    
    [data-theme="light"] .meteor-viewing-title {
        color: var(--primary-color, #8b6914);
    }
    
    .meteor-viewing-tips {
        list-style: none;
        padding: 0;
        margin: 0;
    }
    
    .meteor-viewing-tips li {
        padding: 0.5rem 0;
        color: var(--text-primary, #e2e8f0);
        font-size: 0.9rem;
        display: flex;
        align-items: flex-start;
        gap: 0.5rem;
    }
    
    [data-theme="dark"] .meteor-viewing-tips li {
        color: rgba(255, 255, 255, 0.9);
    }
    
    .meteor-viewing-tips li:before {
        content: "•";
        color: var(--primary-color, #e29f2d);
        font-weight: bold;
        margin-right: 0.25rem;
    }
    
    [data-theme="light"] .meteor-viewing-tips li:before {
        color: var(--primary-color, #8b6914);
    }
    
    .meteor-major-star {
        color: var(--primary-color, #e29f2d);
    }
    
    [data-theme="light"] .meteor-major-star {
        color: var(--primary-color, #8b6914);
    }
    
    .meteor-shower-meta {
        color: var(--text-muted, #94a3b8);
    }
    
    .meteor-shower-description {
        color: var(--text-primary, #e2e8f0);
        margin-bottom: 1rem;
        font-size: 0.9rem;
        opacity: 0.9;
    }
    
    [data-theme="dark"] .meteor-shower-description {
        color: rgba(255, 255, 255, 0.8);
    }
    
    [data-theme="light"] .meteor-shower-description {
        color: var(--text-primary, #1e293b);
        opacity: 0.85;
    }
    
    @media (max-width: 768px) {
        .meteor-shower-details {
            grid-template-columns: 1fr;
        }
        
        .meteor-shower-header {
            flex-direction: column;
            gap: 0.75rem;
        }
    }
</style>

