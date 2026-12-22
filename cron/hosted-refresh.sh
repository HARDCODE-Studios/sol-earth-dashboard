#!/bin/bash
# Invoked directly by xneelo Cronjob Manager, not by PHP or a web request.
set -u

group="${1:-two-hourly}"
case "$group" in two-hourly|daily|swpc-products) ;; *) echo 'Unknown refresh group' >&2; exit 2 ;; esac
php_cli="${SOL_EARTH_PHP_CLI:-/usr/bin/php-wrapper}"
if [ ! -x "$php_cli" ]; then echo 'Configured PHP CLI is not executable' >&2; exit 2; fi
base="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)" || exit 2
plan="$("$php_cli" "$base/hosted-refresh.php" plan "$group")" || exit 2
[ -n "$plan" ] || { echo 'Scheduled job list is empty' >&2; exit 2; }

# Fail closed on overlap; use a private lock shared by the three groups.
lock="$HOME/.sol-earth-refresh.lock"
if ! (umask 077; mkdir "$lock") 2>/dev/null; then echo 'Sol Earth refresh already running, or private lock unavailable' >&2; exit 1; fi
trap 'rmdir "$lock"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

failed=0
scan_ok=0
while read -r key file; do
    if [[ ! "$key" =~ ^[a-z0-9_]+$ || ! "$file" =~ ^[a-z0-9_]+[.]php$ ]] || [ ! -f "$base/$file" ]; then
        echo 'Unexpected scheduled job entry' >&2
        failed=1
        continue
    fi
    case "$key" in
        cache_swpc_images|swpc_products)
            if [ "$scan_ok" -ne 1 ]; then
                echo "Skipping $key because the prerequisite scan failed" >&2
                "$php_cli" "$base/hosted-refresh.php" record "$key" 1 0 || :
                failed=1
                continue
            fi
            ;;
    esac
    echo "Starting $key"
    started=$SECONDS
    status=0
    "$php_cli" "$base/$file" || status=$?
    elapsed=$((SECONDS - started))
    if ! "$php_cli" "$base/hosted-refresh.php" record "$key" "$status" "$elapsed"; then
        echo "Could not record status for $key" >&2
        failed=1
    fi
    if [ "$status" -ne 0 ]; then
        echo "$key exited with code $status" >&2
        failed=1
    elif [ "$key" = swpc_images ] || [ "$key" = swpc_animations ]; then
        scan_ok=1
    fi
    sleep 3
done <<< "$plan"
exit "$failed"
