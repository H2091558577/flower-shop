package org.linlinjava.litemall.db.service;

/**
 * 退款收尾处理器的注册入口（供 litemall-wx-api 在启动时实现）。
 * <p>
 * 之所以不直接让后台依赖 wx 模块：litemall-admin-api 与 litemall-wx-api 互相独立，
 * 加上跨模块依赖会形成环。这里只暴露一个静态注册方法，两边都只依赖 litemall-db。
 */
public final class RefundHooks {

    private RefundHooks() {
    }

    /**
     * 注册一个退款收尾处理器，重复注册无副作用（由 REGISTRY 保证线程安全）。
     *
     * @param processor 处理器
     */
    public static void register(RefundPostProcessor processor) {
        if (processor != null && !RefundPostProcessor.REGISTRY.contains(processor)) {
            RefundPostProcessor.REGISTRY.add(processor);
        }
    }

    /**
     * 通知所有已注册的处理器：某订单已完成退款。
     * <p>
     * 单个处理器异常不影响其他处理器，也不影响调用方的主流程。
     *
     * @param orderId 已退款的订单ID
     */
    public static void fireRefunded(Integer orderId) {
        for (RefundPostProcessor processor : RefundPostProcessor.REGISTRY) {
            try {
                processor.onRefunded(orderId);
            } catch (Exception ignore) {
                // 收尾失败不应让退款本身回滚，开发者可在此补充日志或补偿任务
            }
        }
    }

    /**
     * 通知所有已注册的处理器：仅作废该订单占用的拼团席位。
     *
     * @param orderId 已退款的订单ID
     */
    public static void fireGrouponClosed(Integer orderId) {
        for (RefundPostProcessor processor : RefundPostProcessor.REGISTRY) {
            try {
                processor.onGrouponClosed(orderId);
            } catch (Exception ignore) {
                // 同上：收尾失败不影响退款主流程
            }
        }
    }
}
