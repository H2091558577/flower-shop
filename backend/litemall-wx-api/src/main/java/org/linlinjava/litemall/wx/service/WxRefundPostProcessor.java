package org.linlinjava.litemall.wx.service;

import org.linlinjava.litemall.db.service.RefundHooks;
import org.linlinjava.litemall.db.service.RefundPostProcessor;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * 退款收尾的跨模块入口。
 * <p>
 * 具体逻辑在 {@link WxOrderService}：handleRefunded 回补库存、返还优惠券并作废拼团席位；
 * closeOrderGroupon 只作废拼团席位。真正的触发点在管理后台，而 litemall-admin-api
 * 不依赖本模块，因此启动时把实现注册到公共模块的 RefundHooks 供后台回调。
 */
@Service
public class WxRefundPostProcessor implements RefundPostProcessor, InitializingBean {

    @Autowired
    private WxOrderService wxOrderService;

    @Override
    public void onRefunded(Integer orderId) {
        wxOrderService.handleRefunded(orderId);
    }

    @Override
    public void onGrouponClosed(Integer orderId) {
        wxOrderService.closeOrderGroupon(orderId);
    }

    @Override
    public void afterPropertiesSet() {
        RefundHooks.register(this);
    }
}
