# 鲜花订购与管理系统 · 虚拟机部署说明

部署目标：把**后端（含网页版客户端、管理后台静态页面、鲜花图片）**放到 VMware 虚拟机
`192.168.43.50` 上运行，局域网内其它电脑用浏览器通过 IP 直接访问。

---

## 一、访问地址

| 入口 | 地址 |
| --- | --- |
| 网页版商城（客户端） | <http://192.168.43.50:8081/> |
| 管理后台 | <http://192.168.43.50:8081/admin/> |
| 后端接口（管理端） | `http://192.168.43.50:8081/admin/**` |
| 后端接口（客户端） | `http://192.168.43.50:8081/wx/**` |
| 鲜花图片 | `http://192.168.43.50:8081/flower/**` |

演示账号：

- 管理后台：`admin123 / admin123`（另有 `mall123 / mall123`、`promotion123 / promotion123`）
- 网页版商城会员：`flower01 / 123456`（`flower02`、`flower03` 同密码）

> 页面、接口、图片全部同源同端口（8081），前端代码里没有任何 `localhost` 硬编码，
> 所以换 IP、换机器访问都不需要改打包产物。

---

## 二、虚拟机环境

| 项目 | 版本 / 信息 |
| --- | --- |
| 系统 | CentOS 7.7 (x86_64)，root / toor |
| JDK | openjdk 11.0.23（`yum install java-11-openjdk`） |
| 数据库 | MySQL 5.7.44（官方 yum 源 `mysql57-community`） |
| 服务端口 | 8081（已在 firewalld 中放行，`ports: 8081/tcp`） |
| 服务管理 | systemd 单元 `litemall.service`（已 enable，开机自启） |

---

## 三、目录结构（虚拟机 /opt/litemall）

```
/opt/litemall
├── app/litemall-all-0.1.0-exec.jar   可执行 jar：后端 + 管理后台 dist + 网页版 + 鲜花图片
├── sql/                              litemall_schema.sql / litemall_table.sql /
│                                     litemall_data.sql / flower_data.sql
├── src/                              完整源码（backend、frontend、tools、docs）
│   ├── backend/                      Maven 多模块后端
│   ├── frontend/flower-web/          网页版客户端源码
│   ├── frontend/litemall-admin/      管理后台源码（已含 dist 打包产物）
│   └── frontend/litemall-wx/         小程序端源码
├── logs/                             运行日志（logback 输出）
└── storage/                          本地对象存储目录（后台上传的图片）
```

固定入口脚本：`/usr/local/bin/litemall-ctl`（start / stop / restart / status / log）。

---

## 四、常用运维命令

```bash
# 服务状态 / 启停 / 日志
systemctl status litemall
systemctl restart litemall
journalctl -u litemall -f
tail -f /opt/litemall/logs/*.log

# 数据库
systemctl status mysqld
mysql -uroot -proot litemall            # 账号 root，密码 root
```

systemd 单元 `/etc/systemd/system/litemall.service` 关键配置：

```ini
WorkingDirectory=/opt/litemall
ExecStart=/usr/bin/java -Dfile.encoding=UTF-8 -jar /opt/litemall/app/litemall-all-0.1.0-exec.jar \
  --server.address=0.0.0.0 \
  --litemall.storage.local.address=http://192.168.43.50:8081/wx/storage/fetch/ \
  --litemall.wx.notify-url=http://192.168.43.50:8081/wx/order/pay-notify
```

---

## 五、数据库

MySQL 5.7，库名 `litemall`（utf8mb4 / utf8mb4_unicode_ci），共 34 张表。
`/etc/my.cnf` 追加了（`# ---- litemall-managed ----` 段落）：

```
character-set-server=utf8mb4
collation-server=utf8mb4_unicode_ci
skip-character-set-client-handshake
sql_mode=STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION
max_connections=300
innodb_buffer_pool_size=256M
plugin-load-add=validate_password.so
validate_password_policy=LOW
validate_password_length=4
```

导入顺序（必须按此顺序，`litemall_data.sql` 提供管理员/角色权限/地区数据）：

```bash
mysql -uroot -proot --default-character-set=utf8mb4 < /opt/litemall/sql/litemall_schema.sql
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/litemall_table.sql
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/litemall_data.sql
mysql -uroot -proot --default-character-set=utf8mb4 litemall < /opt/litemall/sql/flower_data.sql
```

导入后自检：35 张表（含图片表 `litemall_image`）。行数会随业务使用变化，随时用下面命令实时核对：

```bash
mysql -uroot -proot -N -B litemall < /opt/litemall/sql/counts.sql
```

关键表基线（结构/种子数据，不随使用变化）：

| 表 | 行数 |
| --- | --- |
| litemall_goods | 50 |
| litemall_category | 28 |
| litemall_goods_product | 150 |
| litemall_goods_attribute | 250 |
| litemall_admin | 3 |
| litemall_role | 3 |
| litemall_permission | 31 |
| litemall_region | 3231 |
| litemall_notice | 2 |
| litemall_user | 3 |

业务表（订单/购物车/足迹/评论/图片等）随演示操作增长，最近一次核查（2026-11-19 13:43 导入本机库后）：
**35 张表共 4524 行**，其中 order 42 / order_goods 44 / cart 45 / footprint 134 / comment 12 / image 173 / log 89 / storage 15。

### 图片存库（litemall_image）

新版把鲜花图片存进了数据库（`litemall_image`，约 20 MB / 173 行），由后端直接吐二进制：

- 访问地址：`GET /wx/image/{id}`（响应带 `ETag` + `Cache-Control: no-cache`，图片换了立即生效、没换返回 304）
- 前端拿到的 `picUrl` 形如 `/wx/image/9?v=137001`，是**相对地址**，所以换 IP / 换端口都不影响图片显示
- 因此「换机器部署」时**图片数据必须跟着数据库一起搬**，光传 jar 是不够的

### 从本机 MySQL 整体搬迁数据

虚拟机上的数据已用**本机 phpStudy MySQL 的 `litemall` 库**整体覆盖过两轮
（2026-11-10 与 2026-11-11 07:10），每次导入后两边 35 张表的 `CHECKSUM TABLE` 完全一致，
所以本机后台/网页上看到的历史订单、评论、购物车、足迹、图片在虚拟机上都一模一样。

以后本机数据有更新，重新搬一次即可：

```bash
# 1) 本机（Windows）导出，注意 --default-character-set=utf8mb4，别用 PowerShell 的 > 重定向
#    （PS 5.1 的 > 会把文件写成 UTF-16，导入必坏）
"D:\phpstudy_pro\Extensions\MySQL5.7.26\bin\mysqldump.exe" ^
  --host=127.0.0.1 --user=root --password=root ^
  --default-character-set=utf8mb4 --single-transaction --quick --hex-blob ^
  --routines --events --triggers --set-gtid-purged=OFF --databases litemall > litemall_local.sql

# 2) 传到虚拟机
scp litemall_local.sql root@192.168.43.50:/opt/litemall/sql/

# 3) 虚拟机导入（先备份，再整库覆盖）
mysqldump -uroot -proot --default-character-set=utf8mb4 --databases litemall \
  > /opt/litemall/sql/backup-$(date +%Y%m%d-%H%M%S).sql
mysql -uroot -proot -e "DROP DATABASE IF EXISTS litemall;"
mysql -uroot -proot --default-character-set=utf8mb4 < /opt/litemall/sql/litemall_local.sql

# 4) 校验：行数 + 校验和
mysql -uroot -proot -N -B litemall < /opt/litemall/sql/counts.sql
mysql -uroot -proot -N -B litemall < /opt/litemall/sql/checksum.sql
```

> 导入后无需重启后端：连接池指向同一个库名，新数据立即生效（本次已实测
> `/admin/dashboard` 返回 orderTotal=9、goodsTotal=50、userTotal=3）。

---

## 六、改了代码怎么重新发布

### 1）只改后端 Java / 静态资源（推荐）

在开发机重新打 jar，然后覆盖并重启：

```bash
# 开发机（Windows）
cd D:\桌面\litemall\backend
set JAVA_HOME=E:\java\jdk-11.0.20
mvn -o -B -DskipTests -pl litemall-all -am package

scp litemall-all\target\litemall-all-0.1.0-exec.jar root@192.168.43.50:/opt/litemall/app/

# 虚拟机
systemctl restart litemall
```

打包时 `litemall-all/pom.xml` 会把 `frontend/litemall-admin/dist`、`frontend/flower-web`、
`litemall-all/src/main/resources/static/flower` 一起塞进 jar 的 `static/` 目录。

### 2）只改管理后台 / 网页版前端

```bash
# 管理后台（Windows，Node 22 需要 legacy provider）
cd D:\桌面\litemall\frontend\litemall-admin
set NODE_OPTIONS=--openssl-legacy-provider
npm run build            # 产物 dist/ 会被下次打 jar 时带进去
```

网页版 `frontend/flower-web` 是原生 JS 站点，无需构建，同样在打 jar 时被带进去。
两者都要**重新打 jar + 上传 + 重启**才会在 8081 生效。

### 3）想在虚拟机上直接编译（不推荐，仅备用）

虚拟机只有 1.8G 内存，本机编译更稳；若必须在 VM 编译：

```bash
yum install -y git maven
cd /opt/litemall/src/backend
mvn -B -DskipTests -pl litemall-all -am package
```

---

## 七、常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| 浏览器打不开 8081 | `firewall-cmd --list-all` 确认 `ports: 8081/tcp`；`ss -lntp \| grep 8081` 确认进程在监听 |
| 打开是空白页或提示接口错误 | `journalctl -u litemall -n 100` 看后端是否连上 MySQL |
| 后台登录提示账号密码错误 | 数据库 `litemall_admin` 是否为空，检查是否漏导 `litemall_data.sql` |
| 页面中文乱码 | 库里数据需按 `--default-character-set=utf8mb4` 导入；`/etc/my.cnf` 已强制 utf8mb4 |
| 后台登录后菜单为空 | 使用了权限较小的账号，用 `admin123` 登录 |
| 小程序端 | `frontend/litemall-wx/config/api.js` 已指向 `http://192.168.43.50:8081/wx/`；本机调试临时改回 `localhost:8081` 即可。开发者工具里保持勾选「不校验合法域名」（`project.config.json` 已是 `urlCheck: false`） |
| 小程序图片不显示 | `utils/util.js` 会把后端返回的相对路径（`/flower/xxx.jpg`）按 `api.IndexUrl` 的域名补成绝对地址，域名改了图片自动跟着改，无需另配 |
| 小程序请求 `/wx/region/list` 返回 404 | 本项目省道选择用的是本地 `utils/area.js`，该接口实际未被调用，属正常现象 |
| 微信支付 | 演示流程用「立即支付」→ `/wx/order/mockpay` 模拟支付，无真实商户号 |

---

## 八、本次部署验证结果

- `GET /` → 200（网页版首页，轮播/分类/鲜花列表正常渲染）
- `GET /admin/` → 200（管理后台登录页正常渲染，账号已预填）
- `GET /wx/home/index` → `errno=0`，返回 50 款鲜花
- `POST /admin/auth/login`（admin123/admin123）→ `errno=0`，`GET /admin/dashboard` 返回 `goodsTotal=50`
- `POST /wx/auth/login`（flower01/123456）→ `errno=0`
- `GET /flower/goods_001.jpg` → 200（图片可访问）
- 虚拟机重启后 `mysqld`、`litemall` 均自动拉起（systemd enable）
---

## 九、地址与版本记录

### 访问地址变更

| 时间 | 地址 | 说明 |
| --- | --- | --- |
| 2026-11-10 | `192.168.100.50` | 首次部署，VM 网卡走 NAT（VMnet8，网关 192.168.100.2） |
| 2026-11-11 起 | **`192.168.43.50`** | VM 网卡改为桥接到 Wi-Fi（192.168.43.0/24，网关 192.168.43.1），静态地址写在 `ifcfg-Wired_connection_1` |

> `192.168.100.50` 现在**不可达**：`/etc/sysconfig/network-scripts/ifcfg-ens33` 里
> `IPADDR=“192.168.100.50”` 用的是**全角引号**，是非法配置，NetworkManager 直接忽略它，
> 转而使用 `Wired connection 1` 这个静态 192.168.43.50 的配置。
>
> 若要回到 `192.168.100.50`：VM 关机 → 网卡改回 NAT(VMnet8) → 开机 →
> 把 ifcfg-ens33 的引号改成半角并 `nmcli con up ens33`，再同步修改本文件、
> systemd 单元里两个 URL、以及小程序 `config/api.js`。

### 最近一次：三端复审修复发布（2026-11-20 00:35，不动数据库）

- 新 jar：`81,045,253` 字节（旧版 81,043,256 备份为 `litemall-all-0.1.0-exec.jar.bak-20261120-003431`）
  - 本机没有独立 Maven，用 IDEA 自带的（`E:\idea\IntelliJ IDEA 2025.2\plugins\maven\lib\maven3\bin\mvn.cmd`，
    `JAVA_HOME=E:\java\jdk-11.0.20`）`mvn -o -B -DskipTests -pl litemall-all -am package`，13 秒构建成功；
    jar 内 `static/js/app.js` 95,057 字节（含 `routeSeq`/`unloginToLogin`），`static/index.html` 版本 `20261120a`
- 本次包含修改说明第十三节的**全部 20 项修复**：
  - 后端 5 文件：`WxAuthController`（登录返回真实昵称）、`WxGoodsController`（评价补 star）、
    `WxCouponController`（expired 语义）、`WxOrderService`（cartId 越权改 402、支付回调复用团购同步、mockpay 补事务）、
    `LitemallImageService`（上传唯一命名，防同名覆盖）
  - 前端 3 文件：`flower-web/js/app.js`、`flower-web/index.html`、`litemall-wx/utils/util.js`
- 源码增量同步到 `/opt/litemall/src`（8 个改动文件 + 修改说明.md + 本说明；VM 上 app.js 与本机 md5 一致）
- 数据库**未导入、未改动**
- 发布后实测（均通过）：
  - `POST /wx/auth/login`(flower01) → `errno=0`，`userInfo.nickName=花小仙`、`username=flower01`（修复前昵称返回的是账号）
  - `GET /wx/goods/detail?id=1` → `errno=0`，`sold=57`，评价对象含 `star` 字段
  - **越权回归**：flower01 带 flower02 的 cartId 提交订单 → `402 参数值不对`（修复前可越权下单；测试购物车行已清理）
  - `GET /` → 200、`GET /admin/` → 200、`GET /wx/image/9` → 200（137,001 B）、`/wx/home/index` errno=0
  - `journalctl -u litemall --since '10 min ago' -p err` 无错误条目

### 上一次：只更新代码（2026-11-19 13:55，不动数据库）

- 新 jar：`81,041,497` 字节（旧版 81,040,900 备份为 `litemall-all-0.1.0-exec.jar.bak-20261119-135538`）
- 此次变化**只在网页版前端**：`BOOT-INF/classes/static/js/app.js` 88,207 → 89,259，
  `BOOT-INF/classes/static/css/app.css` 30,749 → 31,514；后端模块 jar 与后台 dist 均未变（入口仍是 `app.faa30227.js`）
- 源码整体替换：1786 个文件（旧目录留 `src-old-20261119-135538`）
- 数据库**未导入**：重启前后 35 张表 `CHECKSUM TABLE` 完全一致；库内数据保持（44 单，其中 42 单有效、2 单已删除）
- 校验：`/js/app.js` 89,259 B、`/css/app.css` 31,514 B、`/index.html` 1,678 B，与本地 `frontend/flower-web` 源文件字节数完全一致
- 功能抽查：详情页出现**规格图片缩略图**（选不同规格换图）、已售/库存显示正常；`/admin/dashboard` → `orders=42, goods=50, users=3`

### 上一次：代码 + 数据库一起发布（2026-11-19 13:43）

- 新 jar：`81,040,900` 字节（旧版 78M 已备份为 `litemall-all-0.1.0-exec.jar.bak-20261119-134308`）
  - 变化模块：`litemall-admin-api`、`litemall-db`、`litemall-wx-api`
  - 管理后台重新构建：入口 `app.faa30227.js` / `runtime.b7f9abaa.js`（渲染后与本地 `dist/index.html` 完全一致）
  - 静态资源 338 项（旧 334 项）
- 源码整体替换：1776 个文件（旧目录留 `src-old-20261119-134308`）
- 数据库：本机导出 40 MB → 导入后 **35 张表 / 4524 行**，与本机 **35/35 张表 `CHECKSUM TABLE` 一致**
  - 覆盖前备份：`/opt/litemall/sql/backup-before-20261119-20261119-134308.sql`（24 M，含当时 VM 上的 44 单）
- 重启后：`/`→200、`/admin/`→200（302 跳 index.html）、`/wx/image/9`→200
  - `/admin/dashboard` → `orders=40`（42 单中 2 单已删除）、`goods=50`、`users=3`
  - `/wx/goods/detail?id=1` 的 `picUrl=/wx/image/9?v=137001` → 137001 字节图片正常返回

### 上一次导入本机数据库（2026-11-11 07:10）

- 本机导出：`mysqldump ... --databases litemall` → **40 MB**（图片表 20 MB，`--hex-blob` 后翻倍）
- 覆盖前先备份虚拟机原库：`/opt/litemall/sql/backup-before-import-20261111-071011.sql`
- 导入后：35 张表、4501 行，与本机 **35/35 张表 `CHECKSUM TABLE` 完全一致**
- 应用无需重启：`/admin/dashboard` 立即返回 `orders=38`（40 单中 2 单已删除）、`goods=50`、`users=3`
- 图片接口实测：`GET /wx/goods/detail?id=1` 的 `picUrl=/wx/image/9?v=137001`
  → `GET /wx/image/9` 返回 `200 image/jpeg 137001 字节`，与 `?v=` 一致

### 上一次重新发布（2026-11-11 07:04，不动数据库）

- 上传并替换 jar：`78M`（原 61M 已备份为 `litemall-all-0.1.0-exec.jar.bak-20261111-070400`）
  - 管理后台为新构建：`runtime` 已拆成独立 chunk（`/admin/static/js/runtime.cb32e5c9.js`）
  - 首页轮播换成真实花艺大图（`/flower/goods_001.jpg` 137 KB）
- 源码目录整体替换：`/opt/litemall/src`（旧目录保留为 `src-old-<时间戳>`）
- 数据库**未导入、未改动**：发布前后 34 张表 `CHECKSUM TABLE` 与行数完全一致
- 服务重启后：`/`→200、`/admin/`→200、`/flower/**`→200、`/wx/**` errno=0