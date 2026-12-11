package org.linlinjava.litemall.admin.web;

import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.apache.shiro.authz.annotation.RequiresPermissions;
import org.linlinjava.litemall.admin.annotation.RequiresPermissionsDesc;
import org.linlinjava.litemall.core.util.ResponseUtil;
import org.linlinjava.litemall.core.validator.Order;
import org.linlinjava.litemall.core.validator.Sort;
import org.linlinjava.litemall.db.domain.LitemallCoupon;
import org.linlinjava.litemall.db.domain.LitemallCouponUser;
import org.linlinjava.litemall.db.service.LitemallCouponService;
import org.linlinjava.litemall.db.service.LitemallCouponUserService;
import org.linlinjava.litemall.db.util.CouponConstant;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.util.StringUtils;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import javax.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/admin/coupon")
@Validated
public class AdminCouponController {
    private final Log logger = LogFactory.getLog(AdminCouponController.class);

    @Autowired
    private LitemallCouponService couponService;
    @Autowired
    private LitemallCouponUserService couponUserService;

    @RequiresPermissions("admin:coupon:list")
    @RequiresPermissionsDesc(menu = {"推广管理", "优惠券管理"}, button = "查询")
    @GetMapping("/list")
    public Object list(String name, Short type, Short status,
                       @RequestParam(defaultValue = "1") Integer page,
                       @RequestParam(defaultValue = "10") Integer limit,
                       @Sort @RequestParam(defaultValue = "add_time") String sort,
                       @Order @RequestParam(defaultValue = "desc") String order) {
        List<LitemallCoupon> couponList = couponService.querySelective(name, type, status, page, limit, sort, order);
        // 附带每个优惠券的已领取数量，后台列表据此显示「优惠已领完」
        Map<String, Object> data = new HashMap<>();
        data.put("list", couponList);
        if (couponList instanceof com.github.pagehelper.Page) {
            com.github.pagehelper.Page<?> paged = (com.github.pagehelper.Page<?>) couponList;
            data.put("total", paged.getTotal());
            data.put("page", paged.getPageNum());
            data.put("limit", paged.getPageSize());
            data.put("pages", paged.getPages());
        } else {
            data.put("total", couponList.size());
            data.put("page", 1);
            data.put("limit", couponList.size());
            data.put("pages", 1);
        }
        Map<Integer, Integer> takenMap = new HashMap<>();
        for (LitemallCoupon coupon : couponList) {
            takenMap.put(coupon.getId(), couponService.countTaken(coupon.getId()));
        }
        data.put("takenMap", takenMap);
        return ResponseUtil.ok(data);
    }

    @RequiresPermissions("admin:coupon:listuser")
    @RequiresPermissionsDesc(menu = {"推广管理", "优惠券管理"}, button = "查询用户")
    @GetMapping("/listuser")
    public Object listuser(Integer userId, Integer couponId, Short status,
                           @RequestParam(defaultValue = "1") Integer page,
                           @RequestParam(defaultValue = "10") Integer limit,
                           @Sort @RequestParam(defaultValue = "add_time") String sort,
                           @Order @RequestParam(defaultValue = "desc") String order) {
        List<LitemallCouponUser> couponList = couponUserService.queryList(userId, couponId, status, page,
                limit, sort, order);
        return ResponseUtil.okList(couponList);
    }

    private Object validate(LitemallCoupon coupon) {
        // 上下架等局部更新只带 id + status，不要求重新提交名称
        boolean partial = StringUtils.isEmpty(coupon.getName())
                && (coupon.getStatus() != null || coupon.getType() != null);
        if (!partial) {
            String name = coupon.getName();
            if (StringUtils.isEmpty(name)) {
                return ResponseUtil.badArgument();
            }
        }
        // 数值字段不允许负数
        if (coupon.getMin() != null && coupon.getMin().compareTo(BigDecimal.ZERO) < 0) {
            return ResponseUtil.fail(401, "最低消费不能为负数");
        }
        if (coupon.getDiscount() != null && coupon.getDiscount().compareTo(BigDecimal.ZERO) < 0) {
            return ResponseUtil.fail(401, "满减金额不能为负数");
        }
        if (coupon.getLimit() != null && coupon.getLimit() < 0) {
            return ResponseUtil.fail(401, "每人限领数量不能为负数");
        }
        if (coupon.getTotal() != null && coupon.getTotal() < 0) {
            return ResponseUtil.fail(401, "优惠券数量不能为负数");
        }
        // 兑换码类型已从管理界面移除，状态只允许 正常(0)/已下架(2)，不再使用已过期(1)
        if (coupon.getStatus() != null && coupon.getStatus() != 0 && coupon.getStatus() != 2) {
            return ResponseUtil.fail(401, "优惠券状态不合法");
        }
        if (coupon.getDays() != null && coupon.getDays() < 0) {
            return ResponseUtil.fail(401, "有效天数不能为负数");
        }
        return null;
    }

    @RequiresPermissions("admin:coupon:create")
    @RequiresPermissionsDesc(menu = {"推广管理", "优惠券管理"}, button = "添加")
    @PostMapping("/create")
    public Object create(@RequestBody LitemallCoupon coupon) {
        Object error = validate(coupon);
        if (error != null) {
            return error;
        }

        // 兑换码类型已从管理界面移除：不再自动生成兑换码，统一按通用领券处理
        if (CouponConstant.TYPE_CODE.equals(coupon.getType())) {
            coupon.setType(CouponConstant.TYPE_COMMON);
        }
        coupon.setCode(null);

        couponService.add(coupon);
        return ResponseUtil.ok(coupon);
    }

    @RequiresPermissions("admin:coupon:read")
    @RequiresPermissionsDesc(menu = {"推广管理", "优惠券管理"}, button = "详情")
    @GetMapping("/read")
    public Object read(@NotNull Integer id) {
        LitemallCoupon coupon = couponService.findById(id);
        return ResponseUtil.ok(coupon);
    }

    @RequiresPermissions("admin:coupon:update")
    @RequiresPermissionsDesc(menu = {"推广管理", "优惠券管理"}, button = "编辑")
    @PostMapping("/update")
    public Object update(@RequestBody LitemallCoupon coupon) {
        Object error = validate(coupon);
        if (error != null) {
            return error;
        }
        if (couponService.updateById(coupon) == 0) {
            return ResponseUtil.updatedDataFailed();
        }
        return ResponseUtil.ok(coupon);
    }

    @RequiresPermissions("admin:coupon:delete")
    @RequiresPermissionsDesc(menu = {"推广管理", "优惠券管理"}, button = "删除")
    @PostMapping("/delete")
    public Object delete(@RequestBody LitemallCoupon coupon) {
        couponService.deleteById(coupon.getId());
        return ResponseUtil.ok();
    }

}
