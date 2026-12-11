set -e
mkdir -p /opt/litemall/logs /opt/litemall/storage
cat >/etc/systemd/system/litemall.service <<'EOF'
[Unit]
Description=litemall flower mall (backend API + admin console + web client)
After=network.target mysqld.service
Wants=mysqld.service

[Service]
Type=simple
WorkingDirectory=/opt/litemall
ExecStart=/usr/bin/java -Dfile.encoding=UTF-8 -jar /opt/litemall/app/litemall-all-0.1.0-exec.jar --server.address=0.0.0.0 --litemall.storage.local.address=http://192.168.100.50:8081/wx/storage/fetch/ --litemall.wx.notify-url=http://192.168.100.50:8081/wx/order/pay-notify
SuccessExitStatus=143
Restart=on-failure
RestartSec=5
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable litemall >/dev/null 2>&1
systemctl restart litemall
echo "== waiting for 8081 =="
for i in $(seq 1 60); do
  if ss -lntp 2>/dev/null | grep -q ':8081'; then echo "LISTENING after ${i}x2s"; break; fi
  sleep 2
done
ss -lntp | grep 8081 || true
systemctl is-active litemall
echo "== tail journal =="
journalctl -u litemall -n 25 --no-pager 2>/dev/null || true