package org.linlinjava.litemall.db.service;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * 退款收尾回调。
 * <p>
 * 「回补库存 / 返还优惠券 / 作废拼团席位」的完整实现放在 litemall-wx-api
 * （见 WxOrderService.handleRefunded），那里已经掌握下单、支付、团购的全部上下文；
 * 而触发点在管理后台（订单管理 → 退款、售后管理 → 退款）。
 * <p>
 * litemall-admin-api 不依赖 litemall-wx-api，反向依赖又会成环，
 * 所以在公共模块定义该接口：wx 侧注册实现，admin 侧注入调用。
 * 没有实现时列表为空，后台会退回自己处理库存与优惠券。
 */
public interface RefundPostProcessor {

    /** 已注册的退款收尾处理器。 */
    List<RefundPostProcessor> REGISTRY = new CopyOnWriteArrayList<>();

    /**
     * 某订单已完成退款后的整体收尾：回补库存 + 返还优惠券 + 作废拼团席位。
     *
     * @param orderId 已退款的订单ID
     */
    void onRefunded(Integer orderId);

    /**
     * 仅作废该订单占用的拼团席位。
     * <p>
     * 后台的订单退款、售后退款已经自行回补库存和返还优惠券，
     * 若再调 onRefunded 会把库存加两遍，所以拆出这个更窄的回调。
     *
     * @param orderId 已退款的订单ID
     */
    default void onGrouponClosed(Integer orderId) {
        // 默认无额外处理
    }
}
