package org.linlinjava.litemall.admin.service;

import com.github.binarywang.wxpay.bean.notify.WxPayNotifyResponse;
import com.github.binarywang.wxpay.bean.request.WxPayRefundRequest;
import com.github.binarywang.wxpay.bean.result.WxPayRefundResult;
import com.github.binarywang.wxpay.exception.WxPayException;
import com.github.binarywang.wxpay.service.WxPayService;
import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.linlinjava.litemall.core.notify.NotifyService;
import org.linlinjava.litemall.core.notify.NotifyType;
import org.linlinjava.litemall.core.util.DateTimeUtil;
import org.linlinjava.litemall.core.util.JacksonUtil;
import org.linlinjava.litemall.core.util.ResponseUtil;
import org.linlinjava.litemall.db.domain.*;
import org.linlinjava.litemall.db.service.*;
import org.linlinjava.litemall.db.util.CouponUserConstant;
import org.linlinjava.litemall.db.util.GrouponConstant;
import org.linlinjava.litemall.db.util.OrderUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.linlinjava.litemall.admin.util.AdminResponseCode.*;
import static org.linlinjava.litemall.admin.util.AdminResponseCode.ORDER_PAY_FAILED;

@Service

public class AdminOrderService {
    private final Log logger = LogFactory.getLog(AdminOrderService.class);

    @Autowired
    private LitemallOrderGoodsService orderGoodsService;
    @Autowired
    private LitemallOrderService orderService;
    @Autowired
    private LitemallGoodsProductService productService;
    @Autowired
    private LitemallUserService userService;
    @Autowired
    private LitemallCommentService commentService;
    @Autowired
    private WxPayService wxPayService;
    @Autowired
    private NotifyService notifyService;
    @Autowired
    private LogHelper logHelper;
    @Autowired
    private LitemallCouponUserService couponUserService;
    @Autowired
    private LitemallGrouponService grouponService;
    @Autowired
    private LitemallGrouponRulesService grouponRulesService;

    /**
     * 订单列表：为团购订单标注「团购订单 / 拼团编号」，并把同一个团的成员订单互相关联起来。
     * <p>
     * litemall_groupon 里开团记录 groupon_id=0（自身 id 即拼团编号），参团记录 groupon_id=开团记录 id，
     * 因此按 teamId = (groupon_id==0 ? 自身id : groupon_id) 归组即可把同团订单聚合。
     * <p>
     * 注意：queryJoinRecord/countGroupon 会过滤掉未支付（STATUS_NONE）的成员，
     * 这里统计整团人数时不能过滤状态，否则开团人未支付时整个团都查不出来。
     */
    @SuppressWarnings("unchecked")
    private void attachGrouponTags(List<OrderVo> list) {
        if (list == null || list.isEmpty()) {
            return;
        }
        List<LitemallGroupon> all = grouponService.queryAllActive();
        // teamId -> 该团成员记录（含未支付，保证成团进度可见）
        Map<Integer, List<LitemallGroupon>> teams = new HashMap<>();
        // orderId -> 所属 teamId
        Map<Integer, Integer> orderTeam = new HashMap<>();
        // orderId -> 订单号（用于同团成员展示）
        Map<Integer, String> orderSnMap = new HashMap<>();
        for (LitemallGroupon g : all) {
            int teamId = (g.getGrouponId() == null || g.getGrouponId() == 0) ? g.getId() : g.getGrouponId();
            teams.computeIfAbsent(teamId, k -> new ArrayList<>()).add(g);
            if (g.getOrderId() != null) {
                orderTeam.put(g.getOrderId(), teamId);
            }
        }
        for (OrderVo vo : list) {
            orderSnMap.put(vo.getId(), vo.getOrderSn());
        }
        // 成团人数按规则缓存一次
        Map<Integer, Integer> ruleMembers = new HashMap<>();
        for (OrderVo vo : list) {
            Integer teamId = orderTeam.get(vo.getId());
            if (teamId == null) {
                continue;
            }
            List<LitemallGroupon> members = teams.get(teamId);
            LitemallGroupon mine = null;
            for (LitemallGroupon m : members) {
                if (vo.getId().equals(m.getOrderId())) {
                    mine = m;
                    break;
                }
            }
            OrderVo.GrouponTag tag = new OrderVo.GrouponTag();
            tag.setTeamId(teamId);
            tag.setMemberCount(members.size());
            tag.setHasTeamMembers(members.size() > 1);
            // 同团其它成员的订单号（本单不在列表页时的成员也能看到关联）
            List<String> teamOrderSns = new ArrayList<>();
            for (LitemallGroupon m : members) {
                String sn = orderSnMap.get(m.getOrderId());
                if (sn != null && !sn.equals(vo.getOrderSn())) {
                    teamOrderSns.add(sn);
                }
            }
            tag.setTeamOrderSns(teamOrderSns);
            if (mine != null) {
                tag.setStatus(mine.getStatus() == null ? null : mine.getStatus().intValue());
                Integer rulesId = mine.getRulesId();
                if (rulesId != null) {
                    Integer need = ruleMembers.get(rulesId);
                    if (need == null) {
                        LitemallGrouponRules rules = grouponRulesService.findById(rulesId);
                        need = rules == null || rules.getDiscountMember() == null ? 0 : rules.getDiscountMember();
                        ruleMembers.put(rulesId, need);
                    }
                    tag.setNeedMembers(need);
                }
            }
            vo.setGrouponTag(tag);
        }
    }

    /**
     * 判断订单是否走的「模拟支付」，即微信侧没有真实交易流水。
     * 演示环境用 /wx/order/mockpay 完成支付：pay_id 以 MOCK 开头（历史数据可能为空），
     * 用户端申请退款时还会把 refund_type 标记为 SIMULATE。这类订单不能调微信退款接口，
     * 否则必然报「订单退款失败」，退款流程会一直卡在「退款中」。
     *
     * @param order 订单
     * @return true 表示应按模拟退款处理
     */
    public static boolean isSimulatedPay(LitemallOrder order) {
        if (order == null) {
            return false;
        }
        if ("SIMULATE".equals(order.getRefundType())) {
            return true;
        }
        String payId = order.getPayId();
        return payId == null || payId.isEmpty() || payId.startsWith("MOCK");
    }

    public Object list(String nickname, String consignee, String orderSn, LocalDateTime start, LocalDateTime end, List<Short> orderStatusArray,
                       Integer page, Integer limit, String sort, String order) {
        Map<String, Object> data = (Map)orderService.queryVoSelective(nickname, consignee, orderSn, start, end, orderStatusArray, page, limit, sort, order);
        // 团购订单标注：同一拼团的成员订单关联到同一个团，列表统一显示「团购订单」
        Object list = data.get("list");
        if (list instanceof List) {
            attachGrouponTags((List<OrderVo>) list);
        }
        return ResponseUtil.ok(data);
    }

    public Object detail(Integer id) {
        LitemallOrder order = orderService.findById(id);
        if (order == null || Boolean.TRUE.equals(order.getDeleted())) {
            return ResponseUtil.badArgumentValue();
        }
        List<LitemallOrderGoods> orderGoods = orderGoodsService.queryByOid(id);
        UserVo user = userService.findUserVoById(order.getUserId());
        Map<String, Object> data = new HashMap<>();
        data.put("order", order);
        data.put("orderGoods", orderGoods);
        data.put("user", user);

        // 团购订单详情：附带同团成员订单，方便一屏查看整个团
        LitemallGroupon mine = grouponService.queryByOrderId(id);
        if (mine != null) {
            int teamId = (mine.getGrouponId() == null || mine.getGrouponId() == 0) ? mine.getId() : mine.getGrouponId();
            List<Map<String, Object>> teammates = new ArrayList<>();
            for (LitemallGroupon m : grouponService.queryJoinRecord(teamId)) {
                if (m.getOrderId() == null || m.getOrderId().equals(id)) {
                    continue;
                }
                LitemallOrder o = orderService.findById(m.getOrderId());
                if (o == null || Boolean.TRUE.equals(o.getDeleted())) {
                    continue;
                }
                Map<String, Object> row = new HashMap<>();
                row.put("orderId", o.getId());
                row.put("orderSn", o.getOrderSn());
                row.put("orderStatus", o.getOrderStatus());
                row.put("actualPrice", o.getActualPrice());
                row.put("consignee", o.getConsignee());
                row.put("mobile", o.getMobile());
                row.put("addTime", o.getAddTime());
                row.put("grouponStatus", m.getStatus());
                teammates.add(row);
            }
            Map<String, Object> tag = new HashMap<>();
            tag.put("teamId", teamId);
            tag.put("memberCount", teammates.size() + 1);
            tag.put("status", mine.getStatus());
            Integer need = 0;
            if (mine.getRulesId() != null) {
                LitemallGrouponRules rules = grouponRulesService.findById(mine.getRulesId());
                if (rules != null && rules.getDiscountMember() != null) {
                    need = rules.getDiscountMember();
                }
            }
            tag.put("needMembers", need);
            data.put("grouponTag", tag);
            data.put("teammates", teammates);
        }

        return ResponseUtil.ok(data);
    }

    /**
     * 订单退款
     * <p>
     * 1. 检测当前订单是否能够退款;
     * 2. 微信退款操作;
     * 3. 设置订单退款确认状态；
     * 4. 订单商品库存回库。
     * <p>
     * TODO
     * 虽然接入了微信退款API，但是从安全角度考虑，建议开发者删除这里微信退款代码，采用以下两步走步骤：
     * 1. 管理员登录微信官方支付平台点击退款操作进行退款
     * 2. 管理员登录litemall管理后台点击退款操作进行订单状态修改和商品库存回库
     *
     * @param body 订单信息，{ orderId：xxx }
     * @return 订单退款操作结果
     */
    @Transactional
    public Object refund(String body) {
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        String refundMoney = JacksonUtil.parseString(body, "refundMoney");
        if (orderId == null) {
            return ResponseUtil.badArgument();
        }
        if (StringUtils.isEmpty(refundMoney)) {
            return ResponseUtil.badArgument();
        }

        LitemallOrder order = orderService.findById(orderId);
        if (order == null) {
            return ResponseUtil.badArgument();
        }

        if (order.getActualPrice().compareTo(new BigDecimal(refundMoney)) != 0) {
            return ResponseUtil.badArgumentValue();
        }

        // 如果订单不是退款状态，则不能退款
        if (!order.getOrderStatus().equals(OrderUtil.STATUS_REFUND)) {
            return ResponseUtil.fail(ORDER_CONFIRM_NOT_ALLOWED, "订单不能确认收货");
        }

        // 演示环境没有微信支付商户号（下单走的是 /wx/order/mockpay 模拟支付），此时真实退款
        // 接口必然失败，因此这里按「模拟退款」处理：直接记账并返还库存 / 优惠券。
        // 判定条件有二：用户端申请退款标记的 SIMULATE，或订单没有微信交易号（即模拟支付）。
        // 接入真实微信支付后，删掉这个分支即可回到下面的微信退款流程。
        if (isSimulatedPay(order)) {
            finishRefund(order, null);
            // finishRefund 已回补库存与返还优惠券，这里只需作废拼团席位
            RefundHooks.fireGrouponClosed(orderId);
            logHelper.logOrderSucceed("退款", "订单编号 " + order.getOrderSn() + "（模拟退款）");
            return ResponseUtil.ok();
        }

        // 微信退款
        WxPayRefundRequest wxPayRefundRequest = new WxPayRefundRequest();
        wxPayRefundRequest.setOutTradeNo(order.getOrderSn());
        wxPayRefundRequest.setOutRefundNo("refund_" + order.getOrderSn());
        // 元转成分
        Integer totalFee = order.getActualPrice().multiply(new BigDecimal(100)).intValue();
        wxPayRefundRequest.setTotalFee(totalFee);
        wxPayRefundRequest.setRefundFee(totalFee);

        WxPayRefundResult wxPayRefundResult;
        try {
            wxPayRefundResult = wxPayService.refund(wxPayRefundRequest);
        } catch (WxPayException e) {
            logger.error(e.getMessage(), e);
            return ResponseUtil.fail(ORDER_REFUND_FAILED, "订单退款失败");
        }
        if (!wxPayRefundResult.getReturnCode().equals("SUCCESS")) {
            logger.warn("refund fail: " + wxPayRefundResult.getReturnMsg());
            return ResponseUtil.fail(ORDER_REFUND_FAILED, "订单退款失败");
        }
        if (!wxPayRefundResult.getResultCode().equals("SUCCESS")) {
            logger.warn("refund fail: " + wxPayRefundResult.getReturnMsg());
            return ResponseUtil.fail(ORDER_REFUND_FAILED, "订单退款失败");
        }

        LocalDateTime now = LocalDateTime.now();
        // 设置订单取消状态
        order.setOrderStatus(OrderUtil.STATUS_REFUND_CONFIRM);
        order.setEndTime(now);
        // 记录订单退款相关信息
        order.setRefundAmount(order.getActualPrice());
        order.setRefundType("微信退款接口");
        order.setRefundContent(wxPayRefundResult.getRefundId());
        order.setRefundTime(now);
        if (orderService.updateWithOptimisticLocker(order) == 0) {
            throw new RuntimeException("更新数据已失效");
        }

        releaseAfterRefund(order);
        // 库存与优惠券上面已处理，这里通知 wx 侧作废该订单占用的拼团席位
        RefundHooks.fireGrouponClosed(orderId);

        //TODO 发送邮件和短信通知，这里采用异步发送
        // 退款成功通知用户, 例如“您申请的订单退款 [ 单号:{1} ] 已成功，请耐心等待到账。”
        // 注意订单号只发后6位
        notifyService.notifySmsTemplate(order.getMobile(), NotifyType.REFUND,
                new String[]{order.getOrderSn().substring(8, 14)});

        logHelper.logOrderSucceed("退款", "订单编号 " + order.getOrderSn());
        return ResponseUtil.ok();
    }

    /**
     * 退款成功后的收尾处理：写订单状态、回补库存、返还优惠券。
     * <p>
     * 模拟退款（无微信支付商户号的演示环境）与真实微信退款共用这段逻辑，
     * 避免两条路径的善后步骤走偏。
     *
     * @param order       处于「退款中」状态的订单
     * @param refundIdFor 退款流水号，模拟退款传 null
     */
    private void finishRefund(LitemallOrder order, String refundIdFor) {
        LocalDateTime now = LocalDateTime.now();
        order.setOrderStatus(OrderUtil.STATUS_REFUND_CONFIRM);
        order.setEndTime(now);
        order.setRefundAmount(order.getActualPrice());
        order.setRefundType("模拟退款");
        order.setRefundContent(StringUtils.isEmpty(refundIdFor) ? "演示环境模拟退款，资金原路退回" : refundIdFor);
        order.setRefundTime(now);
        if (orderService.updateWithOptimisticLocker(order) == 0) {
            throw new RuntimeException("更新数据已失效");
        }
        releaseAfterRefund(order);
    }

    /**
     * 退款后回补库存并返还优惠券。
     */
    private void releaseAfterRefund(LitemallOrder order) {
        Integer orderId = order.getId();

        // 商品货品数量增加
        List<LitemallOrderGoods> orderGoodsList = orderGoodsService.queryByOid(orderId);
        for (LitemallOrderGoods orderGoods : orderGoodsList) {
            Integer productId = orderGoods.getProductId();
            Short number = orderGoods.getNumber();
            if (productService.addStock(productId, number) == 0) {
                throw new RuntimeException("商品货品库存增加失败");
            }
        }

        // 返还优惠券
        List<LitemallCouponUser> couponUsers = couponUserService.findByOid(orderId);
        for (LitemallCouponUser couponUser : couponUsers) {
            // 优惠券状态设置为可使用
            couponUser.setStatus(CouponUserConstant.STATUS_USABLE);
            couponUser.setUpdateTime(LocalDateTime.now());
            couponUserService.update(couponUser);
        }
    }

    /**
     * 发货
     * 1. 检测当前订单是否能够发货
     * 2. 设置订单发货状态
     *
     * @param body 订单信息，{ orderId：xxx, shipSn: xxx, shipChannel: xxx }
     * @return 订单操作结果
     * 成功则 { errno: 0, errmsg: '成功' }
     * 失败则 { errno: XXX, errmsg: XXX }
     */
    public Object ship(String body) {
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        String shipSn = JacksonUtil.parseString(body, "shipSn");
        String shipChannel = JacksonUtil.parseString(body, "shipChannel");
        if (orderId == null || shipSn == null || shipChannel == null) {
            return ResponseUtil.badArgument();
        }

        LitemallOrder order = orderService.findById(orderId);
        if (order == null) {
            return ResponseUtil.badArgument();
        }

        // 如果订单不是已付款状态，则不能发货
        if (!order.getOrderStatus().equals(OrderUtil.STATUS_PAY)) {
            return ResponseUtil.fail(ORDER_CONFIRM_NOT_ALLOWED, "订单不能确认收货");
        }

        order.setOrderStatus(OrderUtil.STATUS_SHIP);
        order.setShipSn(shipSn);
        order.setShipChannel(shipChannel);
        order.setShipTime(LocalDateTime.now());
        if (orderService.updateWithOptimisticLocker(order) == 0) {
            return ResponseUtil.updatedDateExpired();
        }

        //TODO 发送邮件和短信通知，这里采用异步发送
        // 发货会发送通知短信给用户:          *
        // "您的订单已经发货，快递公司 {1}，快递单 {2} ，请注意查收"
        notifyService.notifySmsTemplate(order.getMobile(), NotifyType.SHIP, new String[]{shipChannel, shipSn});

        logHelper.logOrderSucceed("发货", "订单编号 " + order.getOrderSn());
        return ResponseUtil.ok();
    }

    /**
     * 删除订单
     * 1. 检测当前订单是否能够删除
     * 2. 删除订单
     *
     * @param body 订单信息，{ orderId：xxx }
     * @return 订单操作结果
     * 成功则 { errno: 0, errmsg: '成功' }
     * 失败则 { errno: XXX, errmsg: XXX }
     */
    public Object delete(String body) {
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        LitemallOrder order = orderService.findById(orderId);
        if (order == null) {
            return ResponseUtil.badArgument();
        }

        // 如果订单不是关闭状态(已取消、系统取消、已退款、用户已确认、系统已确认)，则不能删除
        Short status = order.getOrderStatus();
        if (!status.equals(OrderUtil.STATUS_CANCEL) && !status.equals(OrderUtil.STATUS_AUTO_CANCEL) &&
                !status.equals(OrderUtil.STATUS_CONFIRM) &&!status.equals(OrderUtil.STATUS_AUTO_CONFIRM) &&
                !status.equals(OrderUtil.STATUS_REFUND_CONFIRM)) {
            return ResponseUtil.fail(ORDER_DELETE_FAILED, "订单不能删除");
        }
        // 删除订单
        orderService.deleteById(orderId);
        // 删除订单商品
        orderGoodsService.deleteByOrderId(orderId);
        logHelper.logOrderSucceed("删除", "订单编号 " + order.getOrderSn());
        return ResponseUtil.ok();
    }

    /**
     * 回复订单商品
     *
     * @param body 订单信息，{ orderId：xxx }
     * @return 订单操作结果
     * 成功则 { errno: 0, errmsg: '成功' }
     * 失败则 { errno: XXX, errmsg: XXX }
     */
    public Object reply(String body) {
        Integer commentId = JacksonUtil.parseInteger(body, "commentId");
        if (commentId == null || commentId == 0) {
            return ResponseUtil.badArgument();
        }
        // 目前只支持回复一次
        LitemallComment comment = commentService.findById(commentId);
        if(comment == null){
            return ResponseUtil.badArgument();
        }
        if (!StringUtils.isEmpty(comment.getAdminContent())) {
            return ResponseUtil.fail(ORDER_REPLY_EXIST, "订单商品已回复！");
        }
        String content = JacksonUtil.parseString(body, "content");
        if (StringUtils.isEmpty(content)) {
            return ResponseUtil.badArgument();
        }
        // 更新评价回复
        comment.setAdminContent(content);
        commentService.updateById(comment);

        return ResponseUtil.ok();
    }

    public Object pay(String body) {
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        String newMoney = JacksonUtil.parseString(body, "newMoney");

        if (orderId == null || StringUtils.isEmpty(newMoney)) {
            return ResponseUtil.badArgument();
        }
        BigDecimal actualPrice = new BigDecimal(newMoney);

        LitemallOrder order = orderService.findById(orderId);
        if (order == null) {
            return ResponseUtil.badArgument();
        }
        if (!order.getOrderStatus().equals(OrderUtil.STATUS_CREATE)) {
            return ResponseUtil.fail(ORDER_PAY_FAILED, "当前订单状态不支持线下收款");
        }

        order.setActualPrice(actualPrice);
        order.setOrderStatus(OrderUtil.STATUS_PAY);
        if (orderService.updateWithOptimisticLocker(order) == 0) {
            return WxPayNotifyResponse.fail("更新数据已失效");
        }

        return ResponseUtil.ok();
    }
}
