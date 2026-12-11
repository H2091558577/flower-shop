set -e
echo "== extract source =="
mkdir -p /opt/litemall/src
tar -xzf /opt/litemall/litemall-src.tar.gz -C /opt/litemall/src
ls /opt/litemall/src
echo "== source tree sample =="
ls /opt/litemall/src/docs | head -n 10

echo "== systemd unit =="
cat >/etc/systemd/system/litemall.service <<'EOF'
[Unit]
Description=litemall flower mall (backend API + admin console + web client)
After=network.target mysqld.service
Wants=mysqld.service

[Service]
Type=simple
WorkingDirectory=/opt/litemall
ExecStart=/usr/bin/java -Dfile.encoding=UTF-8 -jar /opt/litemall/app/litemall-all-0.1.0-exec.jar
SuccessExitStatus=143
Restart=on-failure
RestartSec=5
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
echo UNIT_OK

echo "== firewall =="
firewall-cmd --permanent --add-port=8081/tcp
firewall-cmd --reload
firewall-cmd --list-ports