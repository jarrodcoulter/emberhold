#!/bin/bash
# Runs a blood command on this project with no network, no root, no view of /home or /root.
# usage: ./sandbox.sh check | test | build ...
set -e
P=$(cd "$(dirname "$0")" && pwd); J=/opt/sbx/game
rm -rf $J; mkdir -p $J; cp "$P"/*.blood $J/; chown -R 65534:65534 $J
unshare --mount --net --pid --fork --ipc --uts --mount-proc bash -c '
mount --make-rprivate /; for d in /root /home /tmp; do mount -t tmpfs tmpfs $d; done; chmod 1777 /tmp; cd /opt/sbx/game
exec timeout 110 setpriv --reuid 65534 --regid 65534 --clear-groups --no-new-privs --bounding-set -all env -i PATH=/opt/sbx/tc:/usr/bin:/bin HOME=/opt/sbx/home TMPDIR=/tmp blood "$@"' _ "$@"
if [ -f $J/emberhold.wasm ]; then cp $J/emberhold.wasm "$P"/; fi
