(function () {
    var panel = null;

    function actionUrl() {
        var path = window.location.pathname || '/';
        var base = path.replace(/[^/]*$/, '');
        return base + 'api/payfast_donate.php';
    }

    function returnPath() {
        var params = new URLSearchParams(window.location.search);
        params.delete('donate');
        var query = params.toString();
        return window.location.pathname + (query ? '?' + query : '');
    }

    function closePanel() {
        if (panel) {
            panel.hidden = true;
        }
    }

    function showError(message) {
        var error = panel.querySelector('.donate-error');
        error.hidden = !message;
        error.textContent = message || '';
    }

    function openPanel() {
        if (!panel) {
            panel = document.createElement('div');
            panel.className = 'donate-panel';
            panel.innerHTML =
                '<form class="donate-sheet" method="post" novalidate>' +
                    '<h2>Donate</h2>' +
                    '<p>Choose an amount in ZAR. Minimum R5. PayFast takes the payment.</p>' +
                    '<label for="donate-amount">Amount</label>' +
                    '<input id="donate-amount" name="amount" type="number" min="5" max="50000" step="0.01" inputmode="decimal" required>' +
                    '<p class="donate-error" hidden></p>' +
                    '<div class="donate-actions">' +
                        '<button type="button" class="donate-cancel">Cancel</button>' +
                        '<button type="submit" class="donate-pay">Continue to PayFast</button>' +
                    '</div>' +
                '</form>';
            document.body.appendChild(panel);

            panel.addEventListener('click', function (event) {
                if (event.target === panel) {
                    closePanel();
                }
            });
            panel.querySelector('.donate-cancel').addEventListener('click', closePanel);
            panel.querySelector('form').addEventListener('submit', function (event) {
                event.preventDefault();
                var input = panel.querySelector('#donate-amount');
                var amount = Number(input.value);
                if (!input.value || amount < 5 || amount > 50000) {
                    showError('Enter an amount from R5 to R50,000.');
                    return;
                }
                showError('');
                var form = event.currentTarget;
                var button = form.querySelector('.donate-pay');
                button.disabled = true;
                fetch(actionUrl(), {
                    method: 'POST',
                    headers: { 'Accept': 'application/json' },
                    body: new URLSearchParams({
                        amount: input.value,
                        return_path: returnPath()
                    })
                }).then(function (response) {
                    return response.json().then(function (data) {
                        if (!response.ok || !data || !data.ok || !data.action || !data.fields) {
                            throw new Error((data && data.message) || 'Could not open PayFast.');
                        }
                        var pay = document.createElement('form');
                        pay.method = 'post';
                        pay.action = data.action;
                        pay.acceptCharset = 'utf-8';
                        Object.keys(data.fields).forEach(function (name) {
                            var field = document.createElement('input');
                            field.type = 'hidden';
                            field.name = name;
                            field.value = data.fields[name];
                            pay.appendChild(field);
                        });
                        document.body.appendChild(pay);
                        pay.submit();
                    });
                }).catch(function (error) {
                    button.disabled = false;
                    showError(error.message || 'Could not open PayFast.');
                });
            });
        }

        panel.hidden = false;
        showError('');
        var amountInput = panel.querySelector('#donate-amount');
        amountInput.focus();
    }

    function showNotice() {
        var params = new URLSearchParams(window.location.search);
        var flag = params.get('donate');
        if (flag !== 'return' && flag !== 'cancel') {
            return;
        }
        var notice = document.createElement('div');
        notice.className = 'donate-notice';
        notice.setAttribute('role', 'status');
        notice.textContent = flag === 'return'
            ? 'Thank you. PayFast will confirm the donation.'
            : 'Donation cancelled.';
        var close = document.createElement('button');
        close.type = 'button';
        close.textContent = 'Close';
        close.addEventListener('click', function () {
            notice.remove();
        });
        notice.appendChild(close);
        document.body.appendChild(notice);

        params.delete('donate');
        var query = params.toString();
        var next = window.location.pathname + (query ? '?' + query : '') + window.location.hash;
        window.history.replaceState({}, '', next);
    }

    document.addEventListener('click', function (event) {
        var button = event.target.closest('#btn-donate');
        if (!button) {
            return;
        }
        event.preventDefault();
        openPanel();
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
            closePanel();
        }
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', showNotice);
    } else {
        showNotice();
    }
})();
