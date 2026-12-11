package org.linlinjava.litemall;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * 页面入口跳转
 *
 * <p>静态资源布局（litemall-all/target/classes/static）：
 * <ul>
 *     <li>/             —— 网页版商城 frontend/flower-web（首页）</li>
 *     <li>/admin/       —— 管理后台 frontend/litemall-admin（Vue，hash 路由）</li>
 *     <li>/flower/**    —— 鲜花图片</li>
 * </ul>
 *
 * <p>Spring Boot 的欢迎页只对根路径生效，因此这里补两个跳转：
 * <br>http://服务器IP:8081/        → 网页版商城
 * <br>http://服务器IP:8081/admin   → 管理后台 /admin/index.html
 */
@Controller
public class WebPageController {

    /** 旧地址兼容：/web → 首页（网页版商城） */
    @GetMapping({"/web", "/web/"})
    public String webIndex() {
        return "redirect:/";
    }

    /** 管理后台：/admin 与 /admin/ 都跳到 SPA 入口 */
    @GetMapping({"/admin", "/admin/"})
    public String adminIndex() {
        return "redirect:/admin/index.html";
    }
}
