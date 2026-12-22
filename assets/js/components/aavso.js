(function () {
    'use strict';

    let campaigns = [];
    let filter = 'Active';

    function esc(value) {
        return $('<div>').text(value == null ? '' : String(value)).html();
    }

    function stateClass(state) {
        if (state === 'Active' || state === 'Accepted') return 'text-success';
        if (state === 'Under Review' || state === 'Submitted') return 'text-warning';
        return 'text-muted';
    }

    function render() {
        const rows = campaigns.filter(function (c) {
            return filter === 'all' || c.state === filter;
        });
        if (!rows.length) {
            $('#aavso-campaigns').html('<div class="text-muted">No ' + esc(filter) + ' campaigns on the newest page. Try Recent.</div>');
            return;
        }
        let html = '';
        rows.forEach(function (c) {
            html += '<div class="mb-2">';
            html += '<div><span class="' + stateClass(c.state) + '">' + esc(c.state) + '</span> ' + esc(c.title) + '</div>';
            html += '<div class="d-flex flex-wrap gap-1 mt-1">';
            (c.target || []).forEach(function (name) {
                html += '<a class="btn btn-sm btn-outline-success" href="aavso-observer.php?star=' + encodeURIComponent(name) + '">' + esc(name) + '</a>';
            });
            html += '</div></div>';
        });
        $('#aavso-campaigns').html(html);
    }

    window.loadAavso = function () {
        $('#aavso-notices').html('<div class="text-muted">Loading AAVSO…</div>');
        $.getJSON('api/aavso.php', { action: 'overview', _: Date.now() })
            .done(function (data) {
                if (!data.success) {
                    $('#aavso-notices').html('<div class="text-warning">' + esc(data.error || 'AAVSO unavailable') + '</div>');
                    return;
                }
                const notices = data.notices || [];
                $('#aavso-notices').html(notices.length
                    ? notices.map(function (n) {
                        const tone = n.level === 'warning' ? 'text-warning' : 'text-info';
                        return '<div class="' + tone + '">' + esc(n.title) + '</div>';
                    }).join('')
                    : '');
                campaigns = data.campaigns || [];
                render();
            })
            .fail(function () {
                $('#aavso-notices').html('<div class="text-warning">AAVSO request failed</div>');
            });
    };

    $(document).on('click', '.aavso-filter', function (e) {
        e.preventDefault();
        e.stopPropagation();
        filter = $(this).data('state');
        render();
    });

    $(document).on('click', '#btn-refresh-aavso', function (e) {
        e.preventDefault();
        e.stopPropagation();
        window.loadAavso();
    });

    $(document).on('submit', '#aavso-star-form', function (e) {
        e.preventDefault();
        const name = $('#aavso-star-name').val();
        if (name) window.location.href = 'aavso-observer.php?star=' + encodeURIComponent(name);
    });
})();
