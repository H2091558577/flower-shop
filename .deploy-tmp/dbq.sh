#!/bin/bash
B=http://127.0.0.1:8081
TOKEN=$(curl -s -X POST $B/admin/auth/login -H 'Content-Type: application/json' --data-binary @/tmp/login.json | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
echo "--- coupon takenMap ---"
curl -s "$B/admin/coupon/list?page=1&limit=3" -H "X-Litemall-Admin-Token: $TOKEN" | grep -o '"takenMap":{[^}]*}'
echo "--- wx home (images from DB) ---"
curl -s "$B/wx/home/index" | grep -o '"errno":[0-9]*'
curl -s "$B/wx/image/9" -o /dev/null -w "image_http=%{http_code}\n"
echo "--- groupon list client ---"
curl -s "$B/wx/groupon/list?page=1&size=5" | head -c 160
echo ""
rm -f /tmp/dbq.sh /tmp/verify.sh /tmp/l.json /tmp/list1.json /tmp/import.log /tmp/orders.json
rm -rf /tmp/jc2
echo CLEANED
