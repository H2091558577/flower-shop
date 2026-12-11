#!/bin/bash
B=http://127.0.0.1:8081
for i in $(seq 1 30); do
  if curl -s -o /dev/null -m 2 $B/admin/index.html; then break; fi
  sleep 4
done
printf '{"username":"admin123","password":"admin123"}' > /tmp/login.json
TOKEN=$(curl -s -X POST $B/admin/auth/login -H 'Content-Type: application/json' --data-binary @/tmp/login.json | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
echo "token_len=${#TOKEN}"

echo "--- order list grouponTag ---"
curl -s "$B/admin/order/list?page=1&limit=60" -H "X-Litemall-Admin-Token: $TOKEN" | grep -o '"grouponTag":{"teamId":[0-9]*[^}]*}' | head -3

echo "--- detail order 51 (deleted -> graceful) ---"
curl -s "$B/admin/order/detail?id=51" -H "X-Litemall-Admin-Token: $TOKEN" | head -c 120
echo ""
echo "--- detail order 50 (normal) ---"
curl -s "$B/admin/order/detail?id=50" -H "X-Litemall-Admin-Token: $TOKEN" | grep -o '"errno":[0-9]*'
echo "--- pages ---"
curl -s -o /dev/null -w "admin=%{http_code} home=" $B/admin/index.html
curl -s -o /dev/null -w "%{http_code}\n" $B/
