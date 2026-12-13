#!/bin/sh
# A LAN party on real devices before a push: the playtest build (dist-playtest/, from tools/promote.sh) served over
# HTTPS to the whole network on port 4418. Friends open the address this prints on the same Wi-Fi, accept the
# self-signed certificate once, and the PARTY card finds each other. (Plain http on a LAN address has no WebCrypto,
# which the party's sealed notes need — localhost and the real https site do.)
set -e
cd "$(dirname "$0")/.."
[ -d dist-playtest ] || { echo "no dist-playtest/ — run tools/promote.sh first"; exit 1; }
pid=$(lsof -t -nP -iTCP:4418 -sTCP:LISTEN 2>/dev/null || true)
[ -n "$pid" ] && kill $pid && sleep 0.5
DBU_LAN=1 nohup npx vite preview --outDir dist-playtest --port 4418 --strictPort --host > /tmp/dbu-lan.log 2>&1 &
for i in $(seq 1 30); do curl -skf -o /dev/null https://localhost:4418/ && break; sleep 0.5; done
ip=$(ipconfig getifaddr en0 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}')
echo "LAN party: https://${ip:-<this machine>}:4418/  (same Wi-Fi; accept the certificate warning once per device)"
