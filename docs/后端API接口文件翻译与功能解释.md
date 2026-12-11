# 后端 API 接口文件翻译与功能解释

> 逐文件翻译并解释 `backend/` 下四个服务模块：**litemall-admin-api**（管理端 API，56 个 Java 文件）、**litemall-wx-api**（客户端 API，47 个）、**litemall-core**（公共基础设施，48 个），并简述 **litemall-all**（一体化打包）与 **litemall-db**（数据层）的角色。
>
> 文件名均为英文驼峰命名，下表"意译"列给出中文对照名；接口明细另见 [API汇总 Excel](API汇总/litemall_API接口汇总.xlsx)，前端页面视角见 [前端页面功能全解.md](前端页面功能全解.md)。

## 通用约定

- **统一响应体**：`{ errno, errmsg, data }`（core 的 `ResponseUtil`）。errno 分段：**0** 成功｜**4xx** 前端参数错（401 参数不对、402 参数值不对）｜**5xx** 后端错（**501 未登录**、502 系统错误、503 业务不支持、504 乐观锁失效、505 更新失败、506 无权限）｜**6xx** 管理端业务码（AdminResponseCode 601~670）｜**7xx** 客户端业务码（WxResponseCode 700~742）。
- **分页惯例**：列表接口统一 `page/limit/sort/order`（默认 add_time/desc），sort/order 由 core 自定义校验注解 @Sort/@Order 白名单防注入；`okList()` 自动附带 total/pages 元数据。
- **动词惯例**：查询 GET、写操作 POST；"标准五件套" = list(查)/create(增)/read(详情)/update(改)/delete(删)。
- **鉴权两套体系**：admin 侧 Shiro（头 `X-Litemall-Admin-Token`，Session 6h，`@RequiresPermissions("admin:xxx:yyy")`）；wx 侧 JWT（头 `X-Litemall-Token`，HS512，载荷即 userId，`@LoginUser` 注解读取，未登录为 null）。

---

# 第一部分 · litemall-admin-api（管理后台 API）

基础包 `org.linlinjava.litemall.admin`，独立运行时端口 **8083**。

## 1.1 非 Controller 文件逐个翻译

| 包/文件 | 意译 | 作用解释 |
|---|---|---|
| `Application.java` | 启动类 | Spring Boot 入口；扫描 db/core/admin 三包，启用 MapperScan、事务、`@EnableScheduling` |
| `resources/application.yml` | 主配置 | 激活 db/core/admin 三个 profile；端口 8083；swagger 生产开关 |
| `resources/application-admin.yml` | admin 专属配置 | 空占位文件 |
| **annotation/** | | |
| `RequiresPermissionsDesc.java` | 权限中文描述注解 | 标在方法上，携带 `menu={一级菜单,二级菜单}` 与 `button="按钮名"`，被 PermissionUtil 扫描后自动生成角色授权树的中文名 |
| **config/** | | |
| `AdminSwagger2Configuration.java` | Swagger 文档配置 | 生成 "litemall-admin API" 在线文档（扫描 admin.web 包） |
| `KaptchaConfig.java` | 图形验证码配置 | Google Kaptcha Producer Bean（100×40、4 位字符）；当前登录校验代码中已注释停用 |
| `ShiroConfig.java` | 安全框架装配 | Realm/会话管理器/过滤器链装配，要点见 1.3 |
| `ShiroExceptionHandler.java` | 安全异常处理器 | 全局 @ControllerAdvice：未认证→`errno 501`，无权限→`errno 502` 的标准 JSON |
| **shiro/** | | |
| `AdminAuthorizingRealm.java` | 管理员认证域 | 认证=按用户名查 `litemall_admin` + BCrypt 比对；授权=按角色集合取角色名与权限串集合 |
| `AdminWebSessionManager.java` | 无状态会话管理器 | 从请求头 `X-Litemall-Admin-Token` 读会话 ID（免 Cookie），超时 6 小时，禁 URL 重写 |
| **service/** | | |
| `LogHelper.java` | 操作日志助手 | 把管理员操作写 `litemall_log`，四类：0 一般/1 安全/2 订单/3 其他，自动附管理员名与 IP |
| `AdminGoodsService.java` | 商品管理服务 | 商品四表(goods/specification/product/attribute)一体化 CRUD；列表附库存合计 stockMap；`updateStock` 直接改库存；编辑后同步购物车冗余字段并生成分享图 |
| `AdminOrderService.java` | 订单管理服务 | 列表/详情/发货 ship/线下收款 pay/退款 refund（模拟支付单走模拟退款分支跳过微信接口）/删除/reply 评价回复；退款回补库存、返还优惠券、作废拼团席位 |
| **job/** 定时任务 | | |
| `CouponJob.java` | 优惠券过期任务 | 每 1 小时把过期券模板与用户券置"已过期" |
| `DbJob.java` | 数据库备份任务 | 每天 05:00 mysqldump 到 `backup/日期.sql`，保留 7 天 |
| `OrderJob.java` | 订单状态任务 | 每天 03:00 超期未确认→自动收货；04:00 关闭超期未评价订单的评价入口 |
| **task/** 延迟任务 | | |
| `AdminTaskStartupRunner.java` | 启动装载器 | 应用启动时把所有上架团购规则按过期时间注册进 core 的 TaskService 延迟队列 |
| `GrouponRuleExpiredTask.java` | 团购过期任务 | 到期触发：规则下线、进行中团置失败、已付订单转待退款 |
| **util/** | | |
| `AdminResponseCode.java` | 管理端错误码表 | 601~670 段：管理员/商品/订单/用户/角色/团购/公告/售后业务码 |
| `Permission.java` | 权限载体 POJO | 聚合一个方法的权限串、中文描述、API 路径 |
| `PermissionUtil.java` | 权限扫描器 | 反射扫 admin.web 全部 Controller，构建"两级菜单→按钮→API"权限树（供角色授权界面） |
| **vo/** 视图对象 | | |
| `CategoryVo.java` | 类目树节点 | 分类+children，两级树展示 |
| `CatVo.java` | 级联选择项 | value/label/children，适配 Element 级联下拉 |
| `PermVo.java` | 权限树节点 | id(权限串)/label(中文)/api/children |
| `RegionVo.java` | 区划节点 | id/name/type/code+children 省市区树 |
| `StatVo.java` | 统计二维表 | columns+rows，前端图表通用结构 |
| **dto/** | | |
| `GoodsAllinone.java` | 商品一体化提交包 | 基本信息+规格数组+属性数组+货品数组，一次发布 |
| `GoodsStockItem.java` | 库存条目 | productId+number，对应"鲜花列表→改库存"批量提交 |

## 1.2 web 包 30 个控制器逐文件翻译

> ★=需 Shiro 权限（列出权限串）；菜单名取自 @RequiresPermissionsDesc。

| # | 文件（意译） | 基础路径 | 接口清单（HTTP 方法+子路径 → 功能） |
|---|---|---|---|
| 1 | AdminAuthController<br>**登录认证** | `/admin/auth` | GET `/kaptcha` 图形验证码(base64)；POST `/login` 账号密码登录→token(会话ID)+adminInfo；POST `/logout` 登出；GET `/info` 当前管理员+角色+权限(转 API 形式)；GET `/401` `/index` `/403` 未登录/成功/无权限占位响应 |
| 2 | AdminIndexController<br>**权限测试样例** | `/admin/index` | `/index` 问候语；`/guest` 游客限定；`/authn` 已认证限定；`/user` 记住我可用；`/admin` `/admin2` 角色限定；GET `/read`★、POST `/write`★ 按钮权限演示(index:permission:*) |
| 3 | AdminAdminController<br>**管理员管理**〔系统管理〕 | `/admin/admin` | 五件套★：list 用户名分页；create 添加(正则+密码≥6+BCrypt，重名 602)；read 详情；update 编辑(禁改密码)；delete 删除(不可删自己，记安全日志) |
| 4 | AdminRoleController<br>**角色管理**〔系统管理〕 | `/admin/role` | list★ 分页；options 角色下拉(公开)；read★；create★(重名 640)；update★；delete★(有管理员关联拒绝 642)；GET /permissions★ 返回系统权限树+角色已授权+本人权限；POST /permissions★ 先删后插授权(`*` 超管角色拒绝变更 641) |
| 5 | AdminUserController<br>**会员管理**〔用户管理〕 | `/admin/user` | GET /list★ 用户名/手机搜索；GET /detail★ 详情；POST /update★ 改昵称/手机/性别/等级/状态（三者共用 admin:user:list） |
| 6 | AdminAddressController<br>**收货地址(只读)** | `/admin/address` | GET /list★ 按用户/姓名分页 |
| 7 | AdminCollectController<br>**用户收藏(只读)** | `/admin/collect` | GET /list★ 按 userId/valueId 分页 |
| 8 | AdminFootprintController<br>**用户足迹(只读)** | `/admin/footprint` | GET /list★ 按用户/商品分页 |
| 9 | AdminHistoryController<br>**搜索历史(只读)** | `/admin/history` | GET /list★ 按用户/关键词分页 |
| 10 | AdminFeedbackController<br>**意见反馈(只读)** | `/admin/feedback` | GET /list★ 反馈分页 |
| 11 | AdminGoodsController<br>**商品(鲜花)管理** | `/admin/goods` | GET /list★ 分页+stockMap 库存合计；GET /catAndBrand 类目品牌下拉(公开)；POST /create★ 整包上架(GoodsAllinone，重名 611)；POST /update★ 受限编辑；GET /detail★ goods+三附表+categoryIds；POST /delete★ 级联删规格/属性/货品；**POST /stock★ 直接改库存**（本项目定制，免进编辑页） |
| 12 | AdminCategoryController<br>**类目管理** | `/admin/category` | GET /list★ 两级树(不分页)；五件套★(level 须 L1/L2)；GET /l1★ 一级下拉 |
| 13 | AdminBrandController<br>**品牌管理** | `/admin/brand` | 五件套★：名称/描述/底价必填 |
| 14 | AdminIssueController<br>**通用问题 FAQ** | `/admin/issue` | 五件套★：question/answer 必填 |
| 15 | AdminKeywordController<br>**搜索关键词** | `/admin/keyword` | 五件套★：关键词+跳转 url+热门/默认标记 |
| 16 | AdminCommentController<br>**评论管理** | `/admin/comment` | GET /list★ 按用户/商品查评价；POST /delete★ 删除（无增改） |
| 17 | AdminOrderController<br>**订单管理** | `/admin/order` | GET /list★ 多条件(昵称/收货人/单号/时间段/状态数组)；GET /channel 物流商列表(公开)；GET /detail★ order+goods+user；POST /ship★ 发货(须已付款，发短信)；POST /pay★ 线下收款(须待付款)；POST /refund★ 退款(须退款中；模拟单走模拟退款)；POST /reply★ 评价回复(每条仅一次 622)；POST /delete★ 仅终态可删 |
| 18 | AdminAftersaleController<br>**售后管理** | `/admin/aftersale` | GET /list★ 分页；POST /recept★ 审核通过(仅申请中)；POST /batch-recept★ 批量通过(忽略失败继续)；POST /reject★ 拒绝；POST /batch-reject★ 批量拒绝；POST /refund★ 打款(仅已受理；退货退款型回补库存，发短信) |
| 19 | AdminCouponController<br>**优惠券管理** | `/admin/coupon` | 五件套★(create 兑换码型自动生成 code)；**GET /listuser★ 用户领券记录**(userId/couponId/状态) |
| 20 | AdminGrouponController<br>**团购管理** | `/admin/groupon` | GET /list★ 规则分页；**GET /listRecord★ 开团记录**(团长+成员+规则+商品)；POST /create★ 建规则并注册过期延迟任务；POST /update★(已下线拒 652)；POST /delete★ |
| 21 | AdminTopicController<br>**专题管理** | `/admin/topic` | 五件套★(read 附关联 goodsList)+**POST /batch-delete★ 批量删除** |
| 22 | AdminAdController<br>**广告管理** | `/admin/ad` | 五件套★：首页广告位 name/content 必填 |
| 23 | AdminNoticeController<br>**通知管理** | `/admin/notice` | GET /list★；POST /create★ 发布并给全体管理员生成收件记录；GET /read★ 含各管理员阅读情况；POST /update★(已被任何人阅读则禁改 660)；POST /delete★ 连带收件记录；POST /batch-delete★ |
| 24 | AdminProfileController<br>**个人中心** | `/admin/profile` | 仅要求登录(authc)：POST /password 改密(验旧密)；GET /nnotice 未读数；GET /lsnotice 我的通知分页；POST /catnotice 阅读(标已读返正文)；POST /bcatnotice 批量已读；POST /rmnotice /brmnotice 单删/批删本人通知 |
| 25 | AdminStorageController<br>**对象存储** | `/admin/storage` | GET /list★；POST /create★ MultipartFile 上传(本地存一份+图片入库并把 url 改写为 `/wx/image/{id}`，本项目定制)；**POST /read★**(注意非常规 GET)；POST /update★ 元数据；POST /delete★ 按 key 删库+删文件 |
| 26 | AdminRegionController<br>**行政区划** | `/admin/region` | GET /clist 按父级查下级；GET /list 全量三级 RegionVo 树（均无权限注解） |
| 27 | AdminStatController<br>**统计报表** | `/admin/stat` | GET /user★(day/users)；GET /order★(day/orders/customers/amount/pcr)；GET /goods★(day/orders/products/amount) |
| 28 | AdminLogController<br>**操作日志(只读)** | `/admin/log` | GET /list★ 按管理员名分页 |
| 29 | AdminConfigController<br>**系统配置** | `/admin/config` | GET+POST `/mall` 商场信息；GET+POST `/express` 运费；GET+POST `/order` 订单时效(更新只写库不刷内存)；GET+POST `/wx` 小程序展示配置。权限串细分 admin:config:xxx:list/updateConfigs |
| 30 | AdminDashbordController<br>**仪表盘**(类名原文如此) | `/admin/dashboard` | GET ""（根路径）返回 userTotal/goodsTotal/productTotal/orderTotal 四总数（无权限注解） |

## 1.3 Shiro 过滤链要点（ShiroConfig）

顺序匹配：`anon` 放行登录相关(`/admin/auth/kaptcha|login|401|403|index`)、测试页(`/admin/index/*`)、以及**前端静态入口**(`/admin`、`/admin/index.html`、`/admin/static/**`、`/admin/tinymce4.7.5/**`——Vue 后台部署在同域 /admin/ 子路径，不放行则页面本身打不开)；其余 `/admin/**` 一律 `authc`。loginUrl=`/admin/auth/401`、successUrl=`/admin/auth/index`、unauthorizedUrl=`/admin/auth/403`。

---

# 第二部分 · litemall-wx-api（客户端 API）

基础包 `org.linlinjava.litemall.wx`，独立运行时端口 **8082**。网页版商城 flower-web 与微信小程序共同调用本模块。

## 2.1 非 Controller 文件逐个翻译

| 包/文件 | 意译 | 作用解释 |
|---|---|---|
| `Application.java` | 启动类 | 扫描 db/core/wx，MapperScan+事务+调度 |
| `annotation/LoginUser.java` | 登录用户参数注解 | 标在形参上，自动注入当前登录 userId（未登录注入 null） |
| `annotation/support/LoginUserHandlerMethodArgumentResolver.java` | 上述注解解析器 | 从头 `X-Litemall-Token` 取 JWT → UserTokenManager 解出 userId |
| `config/WxSwagger2Configuration.java` | Swagger 文档配置 | 分组 "wx"，扫描 wx.web |
| `config/WxWebMvcConfiguration.java` | MVC 配置 | 注册上面的参数解析器 |
| `dto/CaptchaItem.java` | 短信验证码条目 | 手机号+码+过期时间 |
| `dto/UserInfo.java` | 微信用户资料 | 昵称/头像/性别/地区 |
| `dto/UserToken.java` | 用户令牌记录 | userId/token/sessionKey/时间戳 |
| `dto/WxLoginInfo.java` | 微信登录入参 | { code, userInfo } |
| `service/UserTokenManager.java` | 令牌管理器 | 静态工具：签发 JWT、token 反查 userId |
| `service/UserInfoService.java` | 用户信息服务 | 按 userId 组装展示信息（含地区三级名称） |
| `service/HomeCacheManager.java` | 首页缓存管理器 | 本地内存缓存(index/catalog/goods 键)，ENABLE=false 默认关闭 |
| `service/CaptchaCodeManager.java` | 短信码内存缓存 | 按手机号存码+有效期，防重放 |
| `service/ImageCaptchaService.java` | 图形验证码服务 | base64 PNG 生成与校验，演示环境替代短信 |
| `service/GetRegionService.java` | 区划解析基类 | WxAddressController 继承它，把"省市区"文本解析成 regionId |
| `service/WxOrderService.java` | **订单核心服务** | 下单/取消/支付/退款/发货通知/优惠券释放(releaseCoupon)，被 Controller、支付回调、延时任务三方复用 |
| `service/WxGrouponRuleService.java` | 团购规则服务 | 规则列表查询并拼装 GrouponRuleVo |
| `service/WxRefundPostProcessor.java` | 退款后置钩子 | 实现 db 模块 RefundPostProcessor 接口：退款成功后回滚库存/关团等收尾 |
| `task/OrderUnpaidTask.java` | 未付款超时任务 | 继承 core Task：超时自动取消订单、回补库存、退还优惠券 |
| `task/TaskStartupRunner.java` | 启动装载器 | 启动时把库中已过/将过期的未付订单重新装入延迟队列 |
| `util/JwtHelper.java` | JWT 工具 | HS512 签发/校验，载荷即 userId（密钥硬编码盐） |
| `util/WxResponseCode.java` | 客户端错误码表 | 7xx 段：认证 700-709/商品 710-713/订单 720-727/团购 730-733/优惠券 740-742 |
| `vo/CouponVo.java` | 优惠券视图 | 券模板字段+用户券状态(available/expired/status) |
| `vo/GrouponRuleVo.java` | 团购规则视图 | 规则+商品信息合并 |

## 2.2 web 包 23 个控制器逐文件翻译

> 🔒=方法带 `@LoginUser` 且判空强制登录（未登录返回 501）；◑=@LoginUser 但作"可选身份"（用于个性化字段/记录足迹）。

| # | 文件（意译） | 基础路径 | 接口清单 |
|---|---|---|---|
| 1 | WxAuthController<br>**注册登录** | `/wx/auth` | POST `/login`🔒 账号登录→token+userInfo；POST `/registerSimple` 简化注册(免短信，网页版用)；POST `/login_by_weixin` 微信 code 授权登录；POST `/regCaptcha` 注册短信码；GET `/captchaImage?key=` 图形验证码；POST `/register` 正式注册(手机码)；POST `/captcha`🔒 申请短信码；POST `/reset` 重置密码(支持图形码)；POST `/resetPhone`🔒；POST `/updateMobile`🔒 换绑手机(演示验登录密码)；POST `/profile`🔒 改资料；POST `/bindPhone`🔒 微信手机号绑定；POST `/logout`🔒；GET `/info`🔒 当前用户信息 |
| 2 | WxIndexController<br>**测试入口** | `/wx/index` | GET `/index` 测试数据（公开） |
| 3 | WxHomeController<br>**首页** | `/wx/home` | GET `/cache?key=` 清缓存调试口；GET `/index`◑ 聚合轮播/新品/热品/品牌/专题/分类/券；GET `/about` 商城介绍(读 config/mall 数据) |
| 4 | WxCatalogController<br>**类目** | `/wx/catalog` | GET `/getfirstcategory` 一级分类；`/getsecondcategory?id=` 二级；`/index?id=` 分类详情(L1+L2+商品)；`/all` 全部分类；`/current?id=` 当前栏目（均公开） |
| 5 | WxBrandController<br>**品牌** | `/wx/brand` | GET `/list` 分页；GET `/detail?id=` 详情（公开） |
| 6 | WxGoodsController<br>**商品(鲜花)** | `/wx/goods` | GET `/detail`◑ 规格/属性/评论数/团购价/收藏状态；GET `/category?id=` 分类下商品；GET `/list` 条件搜索分页(写搜索历史)；GET `/related?id=` 相关推荐；GET `/count` 上架总数 |
| 7 | WxSearchController<br>**搜索** | `/wx/search` | GET `/index`◑ 搜索页(历史+热词)；GET `/helper?keyword=` 联想词；POST `/clearhistory`🔒 清空历史 |
| 8 | WxTopicController<br>**专题** | `/wx/topic` | GET `/list` 分页；GET `/detail`◑ 详情含关联商品；GET `/related?id=` 相关专题 |
| 9 | WxCartController<br>**购物车(全🔒)** | `/wx/cart` | GET `/index` 列表；POST `/add` 加购；POST `/fastadd` 立即购买式加购；POST `/update` 改数量/规格；POST `/checked` 勾选；POST `/delete` 批量删；GET `/goodscount` 角标数；GET `/checkout` 结算试算(地址/运费/优惠) |
| 10 | WxOrderController<br>**订单(除回调外全🔒)** | `/wx/order` | GET `/list` showType 分状态；GET `/detail`；POST `/submit` 下单；POST `/cancel`；POST `/prepay` JSAPI 预支付；POST `/h5pay` H5 支付；POST `/pay-notify` 微信异步回调(公开，XML)；POST `/refund` 申请退款；POST `/confirm` 收货；POST `/mockpay` 模拟支付(演示)；POST `/delete`；GET `/goods?ogid=` 待评价商品；GET `/mycomment` 我的评价；POST `/comment` 评价。**逻辑基本委托 WxOrderService** |
| 11 | WxCouponController<br>**优惠券** | `/wx/coupon` | GET `/list` 可领(公开)；GET `/mylist`🔒；GET `/selectlist`🔒 下单可用券；POST `/receive`🔒 领取；POST `/exchange`🔒 码兑换 |
| 12 | WxGrouponController<br>**团购拼团** | `/wx/groupon` | GET `/list` 规则(公开)；GET `/ongoing` 他人未满员团(公开)；GET `/detail`◑ 活动详情；GET `/join?grouponId=` 参团快照(公开)；GET `/my`🔒 我开/参的团 |
| 13 | WxCommentController<br>**评论** | `/wx/comment` | POST `/post`🔒 发表(type 0 商品/1 专题)；GET `/count` 数量(公开)；GET `/list` 分页(showType 1 只看有图，公开) |
| 14 | WxCollectController<br>**收藏** | `/wx/collect` | GET `/list`🔒 type 区分商品/专题；POST `/addordelete`🔒 切换收藏 |
| 15 | WxFootprintController<br>**足迹** | `/wx/footprint` | POST `/delete`🔒 删单条；GET `/list`🔒 分页 |
| 16 | WxAddressController<br>**收货地址(全🔒，继承区划解析)** | `/wx/address` | GET `/list`；GET `/detail?id=`；POST `/save` 新增/更新(默认地址互斥、区域名→regionId)；POST `/delete` |
| 17 | WxAftersaleController<br>**售后** | `/wx/aftersale` | GET `/list`🔒 售后单分页；GET `/detail?orderId=`🔒；POST `/submit`🔒 申请；POST `/cancel`🔒；POST `/refund`🔒 仅退款申请 |
| 18 | WxFeedbackController<br>**意见反馈** | `/wx/feedback` | POST `/submit`🔒 |
| 19 | WxIssueController<br>**帮助中心 FAQ** | `/wx/issue` | GET `/list?question=`（公开） |
| 20 | WxMsgController<br>**公众号消息** | `/wx/msg` | GET `/config` 服务器 token 校验(text/plain)；POST `/config` 接收/回复推送(XML)（均公开） |
| 21 | WxStorageController<br>**对象存储** | `/wx/storage` | POST `/upload` 上传(MultipartFile)；GET `/fetch/{key:.+}` 流式读取；GET `/download/{key:.+}` 附件下载（后两者公开＝本地存储模式下图片对外 URL 出口） |
| 22 | WxImageController<br>**数据库内嵌图片** | `/wx/image` | GET `/{id}` 返回 BLOB 字节；GET `/info/{id}` 元信息(调试)（公开；配合 admin 上传时的 url 改写） |
| 23 | WxUserController<br>**用户概况** | `/wx/user` | GET `/index`🔒 个人中心统计(订单四态数量等) |

---

# 第三部分 · litemall-core（公共基础设施层）

被 admin-api / wx-api / all 共同依赖，无对外 REST 接口，提供横切能力。

| 包/文件 | 意译 | 作用解释 |
|---|---|---|
| **config/** | | |
| `GlobalExceptionHandler.java` | 全局异常处理 | @ControllerAdvice：参数非法/类型不匹配/缺参/报文不可读/校验失败→401/402；兜底 Exception→502 |
| `CorsConfig.java` | 跨域配置 | CorsFilter：任意源/头/方法 + allowCredentials，maxAge 30 天 |
| `JacksonConfig.java` | JSON 序列化配置 | LocalDateTime `yyyy-MM-dd HH:mm:ss`、NON_NULL、忽略未知属性、日期不用时间戳 |
| `ValidatorConfiguration.java` | 校验器配置 | Hibernate Validator fail_fast=true（首个违规即返回） |
| `AsyncConfig.java` | 异步配置 | @EnableAsync，支撑 NotifyService 异步发信 |
| `WxConfig.java` / `WxProperties.java` | 微信配置 | 读 `litemall.wx.*`(appid/secret/mchId/mchKey/notifyUrl/keyPath/token/aesKey)，装配 WxMaService(小程序)与 WxPayService(微信支付) Bean |
| **notify/** 通知 | | |
| `NotifyService.java` | 通知门面 | 邮件 notifyMail / 短信 notifySms(异步·同步) / 微信模板消息三类通道；未启用静默跳过 |
| `SmsSender.java` | 短信发送接口 | send / sendWithTemplate |
| `AliyunSmsSender.java` / `TencentSmsSender.java` | 阿里云/腾讯云短信实现 | 签名+模板 ID 对接 |
| `SmsResult.java` | 发送结果包装 | successful + 原始 result |
| `NotifyType.java` | 通知类型枚举 | paySucceed/ship/refund/captcha，按名匹配 yml 模板列表 |
| `config/NotifyAutoConfiguration.java` + `NotifyProperties.java` | 通知条件装配 | 按 `litemall.notify` 开关装配 MailSender、选 active 的 SmsSender、NotifyService |
| **express/** 物流 | | |
| `ExpressService.java` | 快递查询服务 | 快递鸟(kdniao)即时查询；getVendors 读配置的供应商表 |
| `config/ExpressAutoConfiguration.java` + `ExpressProperties.java` | 物流条件装配 | `litemall.express.{enable,appId,appKey,vendors}` |
| `dao/ExpressInfo.java` / `Traces.java` | 运单/轨迹 DTO | 状态与轨迹节点 |
| **storage/** 对象存储 | | |
| `Storage.java` | 存储抽象接口 | store/loadAll/load/loadAsResource/delete/generateUrl 六件套 |
| `LocalStorage.java` / `QiniuStorage.java` / `AliyunStorage.java` / `TencentStorage.java` | 本地磁盘/七牛/阿里 OSS/腾讯 COS 实现 | 四种介质同一接口 |
| `StorageService.java` | 存储唯一入口 | store() 随机 20 位 key 查重→写物理存储→LitemallStorage 记录落库 |
| `config/StorageAutoConfiguration.java` + `StorageProperties.java` | 存储条件装配 | 按 `litemall.storage.active` 选实现 |
| **qcode/** | | |
| `QCodeService.java` | 太阳码/分享图服务 | 调 WxMaService 生成小程序无限量太阳码，Graphics2D 把商品图/名画进背景模板，经 StorageService 存图返 URL；受 SystemConfig 分享开关控制 |
| **task/** 延迟任务框架 | | |
| `Task.java` | 延迟任务抽象 | 实现 Delayed+Runnable，构造传(id, 延迟毫秒)，按 id 去重 |
| `TaskService.java` | 延迟队列引擎 | @PostConstruct 起单线程死循环 take() 到期即 run()；addTask/removeTask。**两模块复用机制**：admin 用它装载团购过期任务(GrouponRuleExpiredTask)，wx 用它装载未付款超时任务(OrderUnpaidTask)；任务体内经 BeanUtil.getBean 拿 Spring Bean（Task 本身非托管对象） |
| **system/** | | |
| `SystemConfig.java` | 静态配置仓库 | HashMap 存首页 limit/分享开关/运费包邮/订单时效/商城名称地址电话经纬度等 getter，全站直读 |
| `SystemInistService.java` | 启动初始化 | 从 litemall_system 表读配置，缺失项写默认值回存 DB，并打印端口/数据库/开关状态表 |
| **util/** | | |
| `ResponseUtil.java` | **统一响应工具** | 见开头 errno 约定；okList 自动附 PageHelper 分页元数据 |
| `BeanUtil.java` | 容器静态访问 | ApplicationContextAware.getBean，供 Task 等非托管对象用 |
| `CharUtil.java` | 随机串工具 | 随机字母/数字串（存储 key） |
| `DateTimeUtil.java` | 日期显示工具 | LocalDateTime 格式化 |
| `HttpUtil.java` | HTTP 小封装 | 简单 POST 表单 |
| `IpUtil.java` | 真实 IP 提取 | 多级 header 解析（支付回调/日志用） |
| `JacksonUtil.java` | JSON 快速解析 | 从 body 按字段取 String/Integer/List/Object、toJson/toMap——Controller 手写解析的主力 |
| `RegexUtil.java` | 正则校验集 | 手机/座机/身份证/邮箱/URL/中文/用户名/IP |
| `SystemInfoPrinter.java` | 启动信息打印 | 控制台表格化输出 |
| `bcrypt/BCrypt.java` + `BCryptPasswordEncoder.java` | 密码散列 | 自包含 BCrypt 实现 encode/matches（不依赖 Spring Security），用户与管理员密码通用 |
| `validator/Sort.java`+`Order.java`(及 Validator) | 排序白名单注解 | @Sort(add_time,id)/@Order(desc,asc) 防排序参数注入，列表接口标配 |

---

# 第四部分 · litemall-all（一体化部署包）与 litemall-db（数据层）

## 4.1 litemall-all —— 生产形态单进程（端口 8081）

| 文件 | 意译 | 作用 |
|---|---|---|
| `Application.java` | 聚合启动类 | scanBasePackages 整个 org.linlinjava.litemall（db+core+admin+wx 四合一），一个 JVM 跑全部 API |
| `WebPageController.java` | 页面跳转入口 | GET `/web`、`/web/` → redirect `/`（网页版商城 flower-web 首页）；GET `/admin`、`/admin/` → redirect `/admin/index.html`（Vue 后台 SPA） |
| `application.yml` | 主配置 | 端口 8081；profiles=db,core,admin,wx；multipart 上限 20MB；静态资源 no-cache（防改版后浏览器拿旧 app.js）；响应压缩开启；static/ 内置 flower 演示图库 |

## 4.2 litemall-db —— 数据层（被所有模块依赖，不展开逐文件）

- `domain/`：72 个文件 = **35 张 litemall_* 表**实体 + MBG Example 类 + OrderVo/OrderGoodsVo/UserVo（表覆盖 ad/address/admin/aftersale/brand/cart/category/collect/comment/coupon(_user)/feedback/footprint/goods(+attribute/product/specification)/groupon(_rules)/issue/keyword/log/notice(_admin)/order(_goods)/permission/region/role/search_history/storage/system/topic/user/image）
- `dao/`：39 个 Mapper 接口 + XML（含手写 OrderMapper/StatMapper/GoodsProductMapper）
- `mybatis/`：3 个 JSON TypeHandler（支撑 gallery、specifications 等 MySQL json 列）
- `service/`：35 个 LitemallXxxService 业务 DAO 封装 + CouponAssignService/CouponVerifyService（券分配校验）+ **RefundHooks/RefundPostProcessor**（退款后置钩子接口，wx 模块实现）+ StatService
- `util/`：**OrderUtil（订单状态机与 handleOption 可操作项计算）**、CouponConstant/CouponUserConstant/GrouponConstant/AftersaleConstant、DbUtil

---

## 附：一次典型请求穿过的文件（帮助理解协作关系）

```
顾客 POST /wx/order/submit
 └ WxOrderController.submit(@LoginUser)          ← LoginUserHandlerMethodArgumentResolver 解 JWT
    └ WxOrderService.submit                      ← RegexUtil/SystemConfig 校验时效
       └ LitemallOrderService(litemall-db)       ← MyBatis 落库
       └ TaskService.addTask(OrderUnpaidTask)    ← core 延迟队列，超时自动取消
商家 POST /admin/order/ship
 └ Shiro authc(X-Litemall-Admin-Token) → AdminOrderController.ship★admin:order:ship
    └ AdminOrderService.ship → ExpressService(查件) + NotifyService(短信) + LogHelper(日志)
    └ 顾客端 GET /wx/order/detail 即见运单号
```
