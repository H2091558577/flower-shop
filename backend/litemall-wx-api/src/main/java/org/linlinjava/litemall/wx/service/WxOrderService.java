package org.linlinjava.litemall.wx.service;

import com.github.binarywang.wxpay.bean.notify.WxPayNotifyResponse;
import com.github.binarywang.wxpay.bean.notify.WxPayOrderNotifyResult;
import com.github.binarywang.wxpay.bean.order.WxPayMpOrderResult;
import com.github.binarywang.wxpay.bean.order.WxPayMwebOrderResult;
import com.github.binarywang.wxpay.bean.request.WxPayUnifiedOrderRequest;
import com.github.binarywang.wxpay.bean.result.BaseWxPayResult;
import com.github.binarywang.wxpay.constant.WxPayConstants;
import com.github.binarywang.wxpay.exception.WxPayException;
import com.github.binarywang.wxpay.service.WxPayService;
import org.apache.commons.io.IOUtils;
import org.apache.commons.lang3.StringUtils;
import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.linlinjava.litemall.core.express.ExpressService;
import org.linlinjava.litemall.core.express.dao.ExpressInfo;
import org.linlinjava.litemall.core.notify.NotifyService;
import org.linlinjava.litemall.core.notify.NotifyType;
import org.linlinjava.litemall.core.qcode.QCodeService;
import org.linlinjava.litemall.core.system.SystemConfig;
import org.linlinjava.litemall.core.task.TaskService;
import org.linlinjava.litemall.core.util.DateTimeUtil;
import org.linlinjava.litemall.core.util.JacksonUtil;
import org.linlinjava.litemall.core.util.ResponseUtil;
import org.linlinjava.litemall.db.domain.*;
import org.linlinjava.litemall.db.service.*;
import org.linlinjava.litemall.db.util.CouponUserConstant;
import org.linlinjava.litemall.db.util.GrouponConstant;
import org.linlinjava.litemall.db.util.OrderHandleOption;
import org.linlinjava.litemall.db.util.OrderUtil;
import org.linlinjava.litemall.core.util.IpUtil;
import org.linlinjava.litemall.wx.task.OrderUnpaidTask;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.Assert;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.linlinjava.litemall.wx.util.WxResponseCode.*;

/**
 * 订单服务
 *
 * <p>
 * 订单状态：
 * 101 订单生成，未支付；102，下单后未支付用户取消；103，下单后未支付超时系统自动取消
 * 201 支付完成，商家未发货；202，订单生产，已付款未发货，但是退款取消；
 * 301 商家发货，用户未确认；
 * 401 用户确认收货； 402 用户没有确认收货超过一定时间，系统自动确认收货；
 *
 * <p>
 * 用户操作：
 * 当101用户未付款时，此时用户可以进行的操作是取消订单，或者付款操作
 * 当201支付完成而商家未发货时，此时用户可以取消订单并申请退款
 * 当301商家已发货时，此时用户可以有确认收货的操作
 * 当401用户确认收货以后，此时用户可以进行的操作是删除订单，评价商品，申请售后，或者再次购买
 * 当402系统自动确认收货以后，此时用户可以删除订单，评价商品，申请售后，或者再次购买
 */
@Service
public class WxOrderService {
    private final Log logger = LogFactory.getLog(WxOrderService.class);

    @Autowired
    private LitemallUserService userService;
    @Autowired
    private LitemallOrderService orderService;
    @Autowired
    private LitemallOrderGoodsService orderGoodsService;
    @Autowired
    private LitemallAddressService addressService;
    @Autowired
    private LitemallCartService cartService;
    @Autowired
    private LitemallRegionService regionService;
    @Autowired
    private LitemallGoodsProductService productService;
    @Autowired
    private WxPayService wxPayService;
    @Autowired
    private NotifyService notifyService;
    @Autowired
    private LitemallGrouponRulesService grouponRulesService;
    @Autowired
    private LitemallGrouponService grouponService;
    @Autowired
    private QCodeService qCodeService;
    @Autowired
    private ExpressService expressService;
    @Autowired
    private LitemallCommentService commentService;
    @Autowired
    private LitemallCouponService couponService;
    @Autowired
    private LitemallCouponUserService couponUserService;
    @Autowired
    private CouponVerifyService couponVerifyService;
    @Autowired
    private TaskService taskService;
    @Autowired
    private LitemallAftersaleService aftersaleService;

    /**
     * 订单列表
     *
     * @param userId   用户ID
     * @param showType 订单信息：
     *                 0，全部订单；
     *                 1，待付款；
     *                 2，待发货；
     *                 3，待收货；
     *                 4，待评价。
     * @param page     分页页数
     * @param limit     分页大小
     * @return 订单列表
     */
    public Object list(Integer userId, Integer showType, Integer page, Integer limit, String sort, String order) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }

        List<Short> orderStatus = OrderUtil.orderStatus(showType);
        List<LitemallOrder> orderList = orderService.queryByOrderStatus(userId, orderStatus, page, limit, sort, order);

        List<Map<String, Object>> orderVoList = new ArrayList<>(orderList.size());

        // 一次性取回本页订单的团购记录，避免逐条 queryByOrderId 造成 N+1 查询
        List<Integer> pageOrderIds = new ArrayList<>(orderList.size());
        for (LitemallOrder o : orderList) {
            pageOrderIds.add(o.getId());
        }
        Map<Integer, LitemallGroupon> grouponByOrder = new HashMap<>();
        for (LitemallGroupon g : grouponService.queryByOrderIds(pageOrderIds)) {
            grouponByOrder.put(g.getOrderId(), g);
        }

        for (LitemallOrder o : orderList) {
            Map<String, Object> orderVo = new HashMap<>();
            orderVo.put("id", o.getId());
            orderVo.put("orderSn", o.getOrderSn());
            orderVo.put("actualPrice", o.getActualPrice());
            orderVo.put("orderStatusText", OrderUtil.orderStatusText(o));
            orderVo.put("handleOption", OrderUtil.build(o));
            orderVo.put("aftersaleStatus", o.getAftersaleStatus());
            // 退款信息：网页版订单列表与详情要显示退款金额、原因和申请时间
            orderVo.put("refundAmount", o.getRefundAmount());
            orderVo.put("refundType", o.getRefundType());
            orderVo.put("refundContent", o.getRefundContent());
            orderVo.put("refundTime", o.getRefundTime());
            // 订单时间：列表页要显示下单时间，之前漏掉了，导致订单列表的时间空白
            orderVo.put("addTime", o.getAddTime());
            orderVo.put("payTime", o.getPayTime());
            orderVo.put("shipTime", o.getShipTime());
            orderVo.put("confirmTime", o.getConfirmTime());

            LitemallGroupon groupon = grouponByOrder.get(o.getId());
            if (groupon != null) {
                orderVo.put("isGroupin", true);
                // 拼团订单要展示成团进度，这里把规则一并带出（人数、剩余时间）
                LitemallGrouponRules rules = grouponRulesService.findById(groupon.getRulesId());
                if (rules != null) {
                    Integer linkId = groupon.getGrouponId() != null && groupon.getGrouponId() > 0
                            ? groupon.getGrouponId() : groupon.getId();
                    orderVo.put("grouponRulesId", rules.getId());
                    orderVo.put("grouponLinkId", linkId);
                    orderVo.put("grouponNeedCount", rules.getDiscountMember());
                    orderVo.put("grouponJoinedCount", grouponService.countGroupon(linkId) + 1);
                    orderVo.put("grouponExpireTime", rules.getExpireTime());
                    orderVo.put("grouponStatus", groupon.getStatus());
                }
            } else {
                orderVo.put("isGroupin", false);
            }

            List<LitemallOrderGoods> orderGoodsList = orderGoodsService.queryByOid(o.getId());
            List<Map<String, Object>> orderGoodsVoList = new ArrayList<>(orderGoodsList.size());
            for (LitemallOrderGoods orderGoods : orderGoodsList) {
                Map<String, Object> orderGoodsVo = new HashMap<>();
                orderGoodsVo.put("id", orderGoods.getId());
                orderGoodsVo.put("goodsName", orderGoods.getGoodsName());
                orderGoodsVo.put("number", orderGoods.getNumber());
                orderGoodsVo.put("picUrl", orderGoods.getPicUrl());
                orderGoodsVo.put("specifications", orderGoods.getSpecifications());
                orderGoodsVo.put("price",orderGoods.getPrice());
                orderGoodsVoList.add(orderGoodsVo);
            }
            orderVo.put("goodsList", orderGoodsVoList);

            orderVoList.add(orderVo);
        }

        return ResponseUtil.okList(orderVoList, orderList);
    }

    /**
     * 订单详情
     *
     * @param userId  用户ID
     * @param orderId 订单ID
     * @return 订单详情
     */
    public Object detail(Integer userId, Integer orderId) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }

        // 订单信息
        LitemallOrder order = orderService.findById(userId, orderId);
        if (null == order) {
            return ResponseUtil.fail(ORDER_UNKNOWN, "订单不存在");
        }
        if (!order.getUserId().equals(userId)) {
            return ResponseUtil.fail(ORDER_INVALID, "不是当前用户的订单");
        }
        Map<String, Object> orderVo = new HashMap<String, Object>();
        orderVo.put("id", order.getId());
        orderVo.put("orderSn", order.getOrderSn());
        orderVo.put("message", order.getMessage());
        orderVo.put("addTime", order.getAddTime());
        // 支付、发货、收货、完成时间：详情页要按时间轴展示，之前没有返回，
        // 前端只能显示下单时间，看起来"时间对不上"
        orderVo.put("payTime", order.getPayTime());
        orderVo.put("shipTime", order.getShipTime());
        orderVo.put("confirmTime", order.getConfirmTime());
        orderVo.put("endTime", order.getEndTime());
        orderVo.put("consignee", order.getConsignee());
        orderVo.put("mobile", order.getMobile());
        orderVo.put("address", order.getAddress());
        orderVo.put("goodsPrice", order.getGoodsPrice());
        orderVo.put("couponPrice", order.getCouponPrice());
        orderVo.put("freightPrice", order.getFreightPrice());
        orderVo.put("actualPrice", order.getActualPrice());
        orderVo.put("orderStatusText", OrderUtil.orderStatusText(order));
        orderVo.put("handleOption", OrderUtil.build(order));
        orderVo.put("aftersaleStatus", order.getAftersaleStatus());
        // 退款信息：申请退款后详情页要显示金额、原因与时间
        orderVo.put("refundAmount", order.getRefundAmount());
        orderVo.put("refundType", order.getRefundType());
        orderVo.put("refundContent", order.getRefundContent());
        orderVo.put("refundTime", order.getRefundTime());
        orderVo.put("expCode", order.getShipChannel());
        orderVo.put("expName", expressService.getVendorName(order.getShipChannel()));
        orderVo.put("expNo", order.getShipSn());

        List<LitemallOrderGoods> orderGoodsList = orderGoodsService.queryByOid(order.getId());

        Map<String, Object> result = new HashMap<>();
        result.put("orderInfo", orderVo);
        result.put("orderGoods", orderGoodsList);

        // 订单状态为已发货且物流信息不为空
        //"YTO", "800669400640887922"
        if (order.getOrderStatus().equals(OrderUtil.STATUS_SHIP)) {
            ExpressInfo ei = expressService.getExpressInfo(order.getShipChannel(), order.getShipSn());
            if(ei == null){
                result.put("expressInfo", new ArrayList<>());
            }
            else {
                result.put("expressInfo", ei);
            }
        }
        else{
            result.put("expressInfo", new ArrayList<>());
        }

        return ResponseUtil.ok(result);

    }

    /**
     * 提交订单
     * <p>
     * 1. 创建订单表项和订单商品表项;
     * 2. 购物车清空;
     * 3. 优惠券设置已用;
     * 4. 商品货品库存减少;
     * 5. 如果是团购商品，则创建团购活动表项。
     *
     * @param userId 用户ID
     * @param body   订单信息，{ cartId：xxx, addressId: xxx, couponId: xxx, message: xxx, grouponRulesId: xxx,  grouponLinkId: xxx}
     * @return 提交订单操作结果
     */
    @Transactional
    public Object submit(Integer userId, String body) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }
        if (body == null) {
            return ResponseUtil.badArgument();
        }
        Integer cartId = JacksonUtil.parseInteger(body, "cartId");
        Integer addressId = JacksonUtil.parseInteger(body, "addressId");
        Integer couponId = JacksonUtil.parseInteger(body, "couponId");
        Integer userCouponId = JacksonUtil.parseInteger(body, "userCouponId");
        String message = JacksonUtil.parseString(body, "message");
        Integer grouponRulesId = JacksonUtil.parseInteger(body, "grouponRulesId");
        Integer grouponLinkId = JacksonUtil.parseInteger(body, "grouponLinkId");

        //如果是团购项目,验证活动是否有效
        if (grouponRulesId != null && grouponRulesId > 0) {
            LitemallGrouponRules rules = grouponRulesService.findById(grouponRulesId);
            //找不到记录
            if (rules == null) {
                return ResponseUtil.badArgument();
            }
            //团购规则已经过期
            if (rules.getStatus().equals(GrouponConstant.RULE_STATUS_DOWN_EXPIRE)) {
                return ResponseUtil.fail(GROUPON_EXPIRED, "团购已过期!");
            }
            // 按到期时间实时拦截：即使后端延时任务还没把状态改成「到期下线」，
            // 过了结束时间也不允许再下单（刷新页面后立即生效）
            if (rules.getExpireTime() != null && rules.getExpireTime().isBefore(LocalDateTime.now())) {
                return ResponseUtil.fail(GROUPON_EXPIRED, "团购已过期!");
            }
            //团购规则已经下线
            if (rules.getStatus().equals(GrouponConstant.RULE_STATUS_DOWN_ADMIN)) {
                return ResponseUtil.fail(GROUPON_OFFLINE, "团购已下线!");
            }

            if (grouponLinkId != null && grouponLinkId > 0) {
                //团购人数已满
                if(grouponService.countGroupon(grouponLinkId) >= (rules.getDiscountMember() - 1)){
                    return ResponseUtil.fail(GROUPON_FULL, "团购活动人数已满!");
                }
                // NOTE
                // 这里业务方面允许用户多次开团，以及多次参团，
                // 但是会限制以下两点：
                // （1）不允许参加已经加入的团购
                if(grouponService.hasJoin(userId, grouponLinkId)){
                    return ResponseUtil.fail(GROUPON_JOIN, "团购活动已经参加!");
                }
                // （2）不允许参加自己开团的团购
                LitemallGroupon groupon = grouponService.queryById(userId, grouponLinkId);
                // if(groupon.getCreatorUserId().equals(userId)){
                //     return ResponseUtil.fail(GROUPON_JOIN, "团购活动已经参加!");
                // }
                if(groupon!=null) {
	                if(groupon.getCreatorUserId().equals(userId)){
	                    return ResponseUtil.fail(GROUPON_JOIN, "团购活动已经参加!");
	                }
                }
            }
        }

        if (cartId == null || addressId == null || couponId == null) {
            return ResponseUtil.badArgument();
        }

        // 收货地址
        LitemallAddress checkedAddress = addressService.query(userId, addressId);
        if (checkedAddress == null) {
            return ResponseUtil.badArgument();
        }

        // 团购优惠
        BigDecimal grouponPrice = new BigDecimal(0);
        LitemallGrouponRules grouponRules = grouponRulesService.findById(grouponRulesId);
        if (grouponRules != null) {
            grouponPrice = grouponRules.getDiscount();
        }

        // 货品价格
        List<LitemallCart> checkedGoodsList = null;
        if (cartId.equals(0)) {
            checkedGoodsList = cartService.queryByUidAndChecked(userId);
        } else {
            // 必须按当前用户过滤：否则拿到别人的 cartId 就能把对方购物车里的
            // 货品按对方的价格下单（与 /wx/cart/checkout 的处理保持一致）
            LitemallCart cart = cartService.findById(userId, cartId);
            if (cart == null) {
                return ResponseUtil.badArgumentValue();
            }
            checkedGoodsList = new ArrayList<>(1);
            checkedGoodsList.add(cart);
        }
        if (checkedGoodsList.size() == 0) {
            return ResponseUtil.badArgumentValue();
        }
        BigDecimal checkedGoodsPrice = new BigDecimal(0);
        for (LitemallCart checkGoods : checkedGoodsList) {
            //  只有当团购规格商品ID符合才进行团购优惠
            if (grouponRules != null && grouponRules.getGoodsId().equals(checkGoods.getGoodsId())) {
                checkedGoodsPrice = checkedGoodsPrice.add(checkGoods.getPrice().subtract(grouponPrice).multiply(new BigDecimal(checkGoods.getNumber())));
            } else {
                checkedGoodsPrice = checkedGoodsPrice.add(checkGoods.getPrice().multiply(new BigDecimal(checkGoods.getNumber())));
            }
        }

        // 获取可用的优惠券信息
        // 使用优惠券减免的金额
        BigDecimal couponPrice = new BigDecimal(0);
        // 如果couponId=0则没有优惠券，couponId=-1则不使用优惠券
        if (couponId != 0 && couponId != -1) {
            LitemallCoupon coupon = couponVerifyService.checkCoupon(userId, couponId, userCouponId, checkedGoodsPrice, checkedGoodsList);
            if (coupon == null) {
                return ResponseUtil.badArgumentValue();
            }
            couponPrice = coupon.getDiscount();
        }


        // 根据订单商品总价计算运费，满足条件（例如88元）则免运费，否则需要支付运费（例如8元）；
        BigDecimal freightPrice = new BigDecimal(0);
        if (checkedGoodsPrice.compareTo(SystemConfig.getFreightLimit()) < 0) {
            freightPrice = SystemConfig.getFreight();
        }

        // 可以使用的其他钱，例如用户积分
        BigDecimal integralPrice = new BigDecimal(0);

        // 订单费用
        BigDecimal orderTotalPrice = checkedGoodsPrice.add(freightPrice).subtract(couponPrice).max(new BigDecimal(0));
        // 最终支付费用
        BigDecimal actualPrice = orderTotalPrice.subtract(integralPrice);

        Integer orderId = null;
        LitemallOrder order = null;
        // 订单
        order = new LitemallOrder();
        order.setUserId(userId);
        order.setOrderSn(orderService.generateOrderSn(userId));
        order.setOrderStatus(OrderUtil.STATUS_CREATE);
        order.setConsignee(checkedAddress.getName());
        order.setMobile(checkedAddress.getTel());
        order.setMessage(message);
        String detailedAddress = checkedAddress.getProvince() + checkedAddress.getCity() + checkedAddress.getCounty() + " " + checkedAddress.getAddressDetail();
        order.setAddress(detailedAddress);
        order.setGoodsPrice(checkedGoodsPrice);
        order.setFreightPrice(freightPrice);
        order.setCouponPrice(couponPrice);
        order.setIntegralPrice(integralPrice);
        order.setOrderPrice(orderTotalPrice);
        order.setActualPrice(actualPrice);

        // 有团购
        if (grouponRules != null) {
            order.setGrouponPrice(grouponPrice);    //  团购价格
        } else {
            order.setGrouponPrice(new BigDecimal(0));    //  团购价格
        }

        // 添加订单表项
        orderService.add(order);
        orderId = order.getId();

        // 添加订单商品表项
        for (LitemallCart cartGoods : checkedGoodsList) {
            // 订单商品
            LitemallOrderGoods orderGoods = new LitemallOrderGoods();
            orderGoods.setOrderId(order.getId());
            orderGoods.setGoodsId(cartGoods.getGoodsId());
            orderGoods.setGoodsSn(cartGoods.getGoodsSn());
            orderGoods.setProductId(cartGoods.getProductId());
            orderGoods.setGoodsName(cartGoods.getGoodsName());
            orderGoods.setPicUrl(cartGoods.getPicUrl());
            orderGoods.setPrice(cartGoods.getPrice());
            orderGoods.setNumber(cartGoods.getNumber());
            orderGoods.setSpecifications(cartGoods.getSpecifications());
            orderGoods.setAddTime(LocalDateTime.now());

            orderGoodsService.add(orderGoods);
        }

        // 删除购物车里面的商品信息
        if(cartId.equals(0)){
            cartService.clearGoods(userId);
        }else{
            cartService.deleteById(cartId);
        }

        // 商品货品数量减少
        for (LitemallCart checkGoods : checkedGoodsList) {
            Integer productId = checkGoods.getProductId();
            LitemallGoodsProduct product = productService.findById(productId);

            int remainNumber = product.getNumber() - checkGoods.getNumber();
            if (remainNumber < 0) {
                throw new RuntimeException("下单的商品货品数量大于库存量");
            }
            if (productService.reduceStock(productId, checkGoods.getNumber()) == 0) {
                throw new RuntimeException("商品货品库存减少失败");
            }
        }

        // 如果使用了优惠券，设置优惠券使用状态
        if (couponId != 0 && couponId != -1) {
            LitemallCouponUser couponUser = couponUserService.findById(userCouponId);
            couponUser.setStatus(CouponUserConstant.STATUS_USED);
            couponUser.setUsedTime(LocalDateTime.now());
            couponUser.setOrderId(orderId);
            couponUserService.update(couponUser);
        }

        //如果是团购项目，添加团购信息
        if (grouponRulesId != null && grouponRulesId > 0) {
            LitemallGroupon groupon = new LitemallGroupon();
            groupon.setOrderId(orderId);
            groupon.setStatus(GrouponConstant.STATUS_NONE);
            groupon.setUserId(userId);
            groupon.setRulesId(grouponRulesId);

            //参与者
            if (grouponLinkId != null && grouponLinkId > 0) {
                //参与的团购记录
                LitemallGroupon baseGroupon = grouponService.queryById(grouponLinkId);
                groupon.setCreatorUserId(baseGroupon.getCreatorUserId());
                groupon.setGrouponId(grouponLinkId);
                groupon.setShareUrl(baseGroupon.getShareUrl());
                grouponService.createGroupon(groupon);
            } else {
                groupon.setCreatorUserId(userId);
                groupon.setCreatorUserTime(LocalDateTime.now());
                groupon.setGrouponId(0);
                grouponService.createGroupon(groupon);
                grouponLinkId = groupon.getId();
            }
        }

        // NOTE: 建议开发者从业务场景核实下面代码，防止用户利用业务BUG使订单跳过支付环节。
        // 如果订单实际支付费用是0，则直接跳过支付变成待发货状态
        boolean payed = false;
        if (order.getActualPrice().equals(new BigDecimal("0.00"))) {
            payed = true;

            LitemallOrder o = new LitemallOrder();
            o.setId(orderId);
            o.setOrderStatus(OrderUtil.STATUS_PAY);
            orderService.updateSelective(o);

            //  支付成功，有团购信息，更新团购信息
            LitemallGroupon groupon = grouponService.queryByOrderId(order.getId());
            if (groupon != null) {
                grouponRules = grouponRulesService.findById(groupon.getRulesId());

                //仅当发起者才创建分享图片
                if (groupon.getGrouponId() == 0) {
                    String url = qCodeService.createGrouponShareImage(grouponRules.getGoodsName(), grouponRules.getPicUrl(), groupon);
                    groupon.setShareUrl(url);
                }
                groupon.setStatus(GrouponConstant.STATUS_ON);
                if (grouponService.updateById(groupon) == 0) {
                    throw new RuntimeException("更新数据已失效");
                }


                List<LitemallGroupon> grouponList = grouponService.queryJoinRecord(groupon.getGrouponId());
                if (groupon.getGrouponId() != 0 && (grouponList.size() >= grouponRules.getDiscountMember() - 1)) {
                    for (LitemallGroupon grouponActivity : grouponList) {
                        grouponActivity.setStatus(GrouponConstant.STATUS_SUCCEED);
                        grouponService.updateById(grouponActivity);
                    }

                    LitemallGroupon grouponSource = grouponService.queryById(groupon.getGrouponId());
                    grouponSource.setStatus(GrouponConstant.STATUS_SUCCEED);
                    grouponService.updateById(grouponSource);
                }
            }

            //TODO 发送邮件和短信通知，这里采用异步发送
            // 订单支付成功以后，会发送短信给用户，以及发送邮件给管理员
            notifyService.notifyMail("新订单通知", order.toString());
            // 这里微信的短信平台对参数长度有限制，所以将订单号只截取后6位
            notifyService.notifySmsTemplateSync(order.getMobile(), NotifyType.PAY_SUCCEED, new String[]{order.getOrderSn().substring(8, 14)});
        }
        else {
            // 订单支付超期任务
            taskService.addTask(new OrderUnpaidTask(orderId));
        }

        Map<String, Object> data = new HashMap<>();
        data.put("orderId", orderId);
        data.put("payed", payed);
        if (grouponRulesId != null && grouponRulesId > 0) {
            data.put("grouponLinkId", grouponLinkId);
        }
        else {
            data.put("grouponLinkId", 0);
        }
        return ResponseUtil.ok(data);
    }

    /**
     * 取消订单
     * <p>
     * 1. 检测当前订单是否能够取消；
     * 2. 设置订单取消状态；
     * 3. 商品货品库存恢复；
     * 4. 返还优惠券；
     *
     * @param userId 用户ID
     * @param body   订单信息，{ orderId：xxx }
     * @return 取消订单操作结果
     */
    @Transactional
    public Object cancel(Integer userId, String body) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        if (orderId == null) {
            return ResponseUtil.badArgument();
        }

        LitemallOrder order = orderService.findById(userId, orderId);
        if (order == null) {
            return ResponseUtil.badArgumentValue();
        }
        if (!order.getUserId().equals(userId)) {
            return ResponseUtil.badArgumentValue();
        }

        LocalDateTime preUpdateTime = order.getUpdateTime();

        // 检测是否能够取消
        OrderHandleOption handleOption = OrderUtil.build(order);
        if (!handleOption.isCancel()) {
            return ResponseUtil.fail(ORDER_INVALID_OPERATION, "订单不能取消");
        }

        // 设置订单已取消状态
        order.setOrderStatus(OrderUtil.STATUS_CANCEL);
        order.setEndTime(LocalDateTime.now());
        if (orderService.updateWithOptimisticLocker(order) == 0) {
            throw new RuntimeException("更新数据已失效");
        }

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
        releaseCoupon(orderId);

        return ResponseUtil.ok();
    }

    /**
     * 付款订单的预支付会话标识
     * <p>
     * 1. 检测当前订单是否能够付款
     * 2. 微信商户平台返回支付订单ID
     * 3. 设置订单付款状态
     *
     * @param userId 用户ID
     * @param body   订单信息，{ orderId：xxx }
     * @return 支付订单ID
     */
    @Transactional
    public Object prepay(Integer userId, String body, HttpServletRequest request) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        if (orderId == null) {
            return ResponseUtil.badArgument();
        }

        LitemallOrder order = orderService.findById(userId, orderId);
        if (order == null) {
            return ResponseUtil.badArgumentValue();
        }
        if (!order.getUserId().equals(userId)) {
            return ResponseUtil.badArgumentValue();
        }

        // 检测是否能够取消
        OrderHandleOption handleOption = OrderUtil.build(order);
        if (!handleOption.isPay()) {
            return ResponseUtil.fail(ORDER_INVALID_OPERATION, "订单不能支付");
        }

        LitemallUser user = userService.findById(userId);
        String openid = user.getWeixinOpenid();
        if (openid == null) {
            return ResponseUtil.fail(AUTH_OPENID_UNACCESS, "订单不能支付");
        }
        WxPayMpOrderResult result = null;
        try {
            WxPayUnifiedOrderRequest orderRequest = new WxPayUnifiedOrderRequest();
            orderRequest.setOutTradeNo(order.getOrderSn());
            orderRequest.setOpenid(openid);
            orderRequest.setBody("订单：" + order.getOrderSn());
            // 元转成分
            int fee = 0;
            BigDecimal actualPrice = order.getActualPrice();
            fee = actualPrice.multiply(new BigDecimal(100)).intValue();
            orderRequest.setTotalFee(fee);
            orderRequest.setSpbillCreateIp(IpUtil.getIpAddr(request));

            result = wxPayService.createOrder(orderRequest);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseUtil.fail(ORDER_PAY_FAIL, "订单不能支付");
        }

        if (orderService.updateWithOptimisticLocker(order) == 0) {
            return ResponseUtil.updatedDateExpired();
        }
        return ResponseUtil.ok(result);
    }

    /**
     * 微信H5支付
     *
     * @param userId
     * @param body
     * @param request
     * @return
     */
    @Transactional
    public Object h5pay(Integer userId, String body, HttpServletRequest request) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        if (orderId == null) {
            return ResponseUtil.badArgument();
        }

        LitemallOrder order = orderService.findById(userId, orderId);
        if (order == null) {
            return ResponseUtil.badArgumentValue();
        }
        if (!order.getUserId().equals(userId)) {
            return ResponseUtil.badArgumentValue();
        }

        // 检测是否能够取消
        OrderHandleOption handleOption = OrderUtil.build(order);
        if (!handleOption.isPay()) {
            return ResponseUtil.fail(ORDER_INVALID_OPERATION, "订单不能支付");
        }

        WxPayMwebOrderResult result = null;
        try {
            WxPayUnifiedOrderRequest orderRequest = new WxPayUnifiedOrderRequest();
            orderRequest.setOutTradeNo(order.getOrderSn());
            orderRequest.setTradeType("MWEB");
            orderRequest.setBody("订单：" + order.getOrderSn());
            // 元转成分
            int fee = 0;
            BigDecimal actualPrice = order.getActualPrice();
            fee = actualPrice.multiply(new BigDecimal(100)).intValue();
            orderRequest.setTotalFee(fee);
            orderRequest.setSpbillCreateIp(IpUtil.getIpAddr(request));

            result = wxPayService.createOrder(orderRequest);

        } catch (Exception e) {
            e.printStackTrace();
        }

        return ResponseUtil.ok(result);
    }

    /**
     * 微信付款成功或失败回调接口
     * <p>
     * 1. 检测当前订单是否是付款状态;
     * 2. 设置订单付款成功状态相关信息;
     * 3. 响应微信商户平台.
     *
     * @param request  请求内容
     * @param response 响应内容
     * @return 操作结果
     */
    @Transactional
    public Object payNotify(HttpServletRequest request, HttpServletResponse response) {
        String xmlResult = null;
        try {
            xmlResult = IOUtils.toString(request.getInputStream(), request.getCharacterEncoding());
        } catch (IOException e) {
            e.printStackTrace();
            return WxPayNotifyResponse.fail(e.getMessage());
        }

        WxPayOrderNotifyResult result = null;
        try {
            result = wxPayService.parseOrderNotifyResult(xmlResult);

            if(!WxPayConstants.ResultCode.SUCCESS.equals(result.getResultCode())){
                logger.error(xmlResult);
                throw new WxPayException("微信通知支付失败！");
            }
            if(!WxPayConstants.ResultCode.SUCCESS.equals(result.getReturnCode())){
                logger.error(xmlResult);
                throw new WxPayException("微信通知支付失败！");
            }
        } catch (WxPayException e) {
            e.printStackTrace();
            return WxPayNotifyResponse.fail(e.getMessage());
        }

        logger.info("处理腾讯支付平台的订单支付");
        logger.info(result);

        String orderSn = result.getOutTradeNo();
        String payId = result.getTransactionId();

        // 分转化成元
        String totalFee = BaseWxPayResult.fenToYuan(result.getTotalFee());
        LitemallOrder order = orderService.findBySn(orderSn);
        if (order == null) {
            return WxPayNotifyResponse.fail("订单不存在 sn=" + orderSn);
        }

        // 检查这个订单是否已经处理过
        if (OrderUtil.hasPayed(order)) {
            return WxPayNotifyResponse.success("订单已经处理成功!");
        }

        // 检查支付订单金额
        if (!totalFee.equals(order.getActualPrice().toString())) {
            return WxPayNotifyResponse.fail(order.getOrderSn() + " : 支付金额不符合 totalFee=" + totalFee);
        }

        order.setPayId(payId);
        order.setPayTime(LocalDateTime.now());
        order.setOrderStatus(OrderUtil.STATUS_PAY);
        if (orderService.updateWithOptimisticLocker(order) == 0) {
            return WxPayNotifyResponse.fail("更新数据已失效");
        }

        //  支付成功，有团购信息，更新团购信息（与模拟支付共用同一套同步逻辑，带空值防护）
        updateGrouponAfterPay(order);

        //TODO 发送邮件和短信通知，这里采用异步发送
        // 订单支付成功以后，会发送短信给用户，以及发送邮件给管理员
        notifyService.notifyMail("新订单通知", order.toString());
        // 这里微信的短信平台对参数长度有限制，所以将订单号只截取后6位
        notifyService.notifySmsTemplateSync(order.getMobile(), NotifyType.PAY_SUCCEED, new String[]{orderSn.substring(8, 14)});

        // 取消订单超时未支付任务
        taskService.removeTask(new OrderUnpaidTask(order.getId()));

        return WxPayNotifyResponse.success("处理成功!");
    }

    /**
     * 订单申请退款
     * <p>
     * 1. 检测当前订单是否能够退款；
     * 2. 设置订单申请退款状态。
     *
     * @param userId 用户ID
     * @param body   订单信息，{ orderId：xxx }
     * @return 订单退款操作结果
     */
    public Object refund(Integer userId, String body) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        if (orderId == null) {
            return ResponseUtil.badArgument();
        }

        LitemallOrder order = orderService.findById(userId, orderId);
        if (order == null) {
            return ResponseUtil.badArgument();
        }
        if (!order.getUserId().equals(userId)) {
            return ResponseUtil.badArgumentValue();
        }

        OrderHandleOption handleOption = OrderUtil.build(order);
        if (!handleOption.isRefund()) {
            return ResponseUtil.fail(ORDER_INVALID_OPERATION, "当前订单不能申请退款");
        }

        String reason = JacksonUtil.parseString(body, "reason");

        // 设置订单申请退款状态，同时把退款金额 / 类型 / 原因 / 申请时间落到订单上。
        // NOTE
        // 演示环境没有微信支付商户号（/wx/order/mockpay 是模拟支付），因此这里的「退款」
        // 同样是模拟的：置为「退款中」并记录申请信息，由管理后台「订单管理 → 退款」
        // 或「售后管理 → 退款」完成实际打款并把订单改为「已退款」。
        // 接入真实微信支付时，应在此调用 wxPayService.refund(...) 成功后再改状态。
        BigDecimal refundAmount = order.getActualPrice();
        order.setOrderStatus(OrderUtil.STATUS_REFUND);
        order.setRefundAmount(refundAmount);
        order.setRefundType("SIMULATE");
        order.setRefundContent(StringUtils.isEmpty(reason) ? "用户申请退款" : reason);
        order.setRefundTime(LocalDateTime.now());
        if (orderService.updateWithOptimisticLocker(order) == 0) {
            return ResponseUtil.updatedDateExpired();
        }

        // 团购订单：退款后这一席不再计入成团人数，避免已退款的订单一直占着名额，
        // 导致整团永远凑不满、也永远不会被超时任务关闭。
        LitemallGroupon groupon = grouponService.queryByOrderId(orderId);
        if (groupon != null) {
            closeGroupon(groupon);
        }

        //TODO 发送邮件和短信通知，这里采用异步发送
        // 有用户申请退款，邮件通知运营人员
        notifyService.notifyMail("退款申请", order.toString());

        Map<String, Object> data = new HashMap<>();
        data.put("orderId", orderId);
        data.put("refundAmount", refundAmount);
        return ResponseUtil.ok(data);
    }

    /**
     * 退款成功后的收尾处理：回补库存、返还优惠券、作废团购席位。
     * <p>
     * 管理后台的「订单退款」「售后退款」在模拟支付 / 模拟退款场景下会回调这里
     * （见 RefundHooks），保证用户端申请退款后，后台打款能把库存和券还回去。
     *
     * @param orderId 已完成退款的订单ID
     */
    public void handleRefunded(Integer orderId) {
        if (orderId == null) {
            return;
        }
        LitemallOrder order = orderService.findById(orderId);
        if (order == null) {
            return;
        }

        // 回补库存（与 AdminOrderService.refund 的行为保持一致）
        List<LitemallOrderGoods> orderGoodsList = orderGoodsService.queryByOid(orderId);
        for (LitemallOrderGoods orderGoods : orderGoodsList) {
            productService.addStock(orderGoods.getProductId(), orderGoods.getNumber());
        }

        // 返还优惠券
        releaseCoupon(orderId);

        closeOrderGroupon(orderId);
    }

    /**
     * 只作废该订单占用的拼团席位。
     * <p>
     * 后台的订单退款 / 售后退款已经自己回补过库存和优惠券，
     * 若再走 {@link #handleRefunded} 会把库存加两遍，所以这里单独拆出来。
     *
     * @param orderId 已退款的订单ID
     */
    public void closeOrderGroupon(Integer orderId) {
        if (orderId == null) {
            return;
        }
        LitemallGroupon groupon = grouponService.queryByOrderId(orderId);
        if (groupon != null) {
            closeGroupon(groupon);
        }
    }

    /**
     * 团购记录作废（订单退款 / 售后退款成功时调用）
     * <p>
     * 1. 参团记录置为 STATUS_FAIL，不再计入 countGroupon / queryJoinRecord，
     *    这样同一个团还能继续接受别人加入；
     * 2. 团长自己的订单退款后这个团已经没人能成团了，直接结束，
     *    否则它会一直挂在「正在拼团」里等人加入。
     */
    private void closeGroupon(LitemallGroupon groupon) {
        groupon.setStatus(GrouponConstant.STATUS_FAIL);
        grouponService.updateById(groupon);

        Integer linkId = groupon.getGrouponId() != null && groupon.getGrouponId() > 0
                ? groupon.getGrouponId() : groupon.getId();
        LitemallGroupon source = grouponService.queryById(linkId);
        if (source == null || !GrouponConstant.STATUS_ON.equals(source.getStatus())) {
            return;
        }

        List<LitemallGroupon> joins = grouponService.queryJoinRecord(linkId);
        if (source.getId().equals(groupon.getId()) || joins.isEmpty()) {
            source.setStatus(GrouponConstant.STATUS_FAIL);
            grouponService.updateById(source);
            for (LitemallGroupon join : joins) {
                join.setStatus(GrouponConstant.STATUS_FAIL);
                grouponService.updateById(join);
            }
        }
    }

    /**
     * 确认收货
     * <p>
     * 1. 检测当前订单是否能够确认收货；
     * 2. 设置订单确认收货状态。
     *
     * @param userId 用户ID
     * @param body   订单信息，{ orderId：xxx }
     * @return 订单操作结果
     */
    public Object confirm(Integer userId, String body) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        if (orderId == null) {
            return ResponseUtil.badArgument();
        }

        LitemallOrder order = orderService.findById(userId, orderId);
        if (order == null) {
            return ResponseUtil.badArgument();
        }
        if (!order.getUserId().equals(userId)) {
            return ResponseUtil.badArgumentValue();
        }

        OrderHandleOption handleOption = OrderUtil.build(order);
        if (!handleOption.isConfirm()) {
            return ResponseUtil.fail(ORDER_INVALID_OPERATION, "订单不能确认收货");
        }

        Short comments = orderGoodsService.getComments(orderId);
        order.setComments(comments);

        order.setOrderStatus(OrderUtil.STATUS_CONFIRM);
        order.setConfirmTime(LocalDateTime.now());
        if (orderService.updateWithOptimisticLocker(order) == 0) {
            return ResponseUtil.updatedDateExpired();
        }
        return ResponseUtil.ok();
    }

    /**
     * 模拟支付（本地演示用）
     * <p>
     * 微信支付需要真实的商户号与证书，课程演示环境下无法完成支付回调，
     * 因此提供该接口直接把未支付订单置为"已付款"，便于演示订单流转。
     * 库存已在提交订单时扣减，这里不再重复扣减。
     *
     * @param userId 用户ID
     * @param body   订单信息，{ orderId：xxx }
     * @return 订单操作结果
     */
    @Transactional
    public Object mockPay(Integer userId, String body) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        if (orderId == null) {
            return ResponseUtil.badArgument();
        }

        LitemallOrder order = orderService.findById(userId, orderId);
        if (order == null) {
            return ResponseUtil.badArgument();
        }
        if (!order.getUserId().equals(userId)) {
            return ResponseUtil.badArgumentValue();
        }

        OrderHandleOption handleOption = OrderUtil.build(order);
        if (!handleOption.isPay()) {
            return ResponseUtil.fail(ORDER_INVALID_OPERATION, "订单不能支付");
        }

        order.setOrderStatus(OrderUtil.STATUS_PAY);
        order.setPayTime(LocalDateTime.now());
        order.setPayId("MOCK" + System.currentTimeMillis());
        if (orderService.updateWithOptimisticLocker(order) == 0) {
            return ResponseUtil.updatedDateExpired();
        }

        // 取消订单超时未支付任务
        taskService.removeTask(new OrderUnpaidTask(order.getId()));

        // 支付成功后同步团购状态：记录从「待支付/未成团」变成「开团中」，
        // 满员则整团置为「成团」。否则「我的拼团」永远查不到记录，
        // 商品详情 / 拼团专区也看不到这个团。
        updateGrouponAfterPay(order);

        return ResponseUtil.ok();
    }

    /**
     * 订单支付成功后同步团购状态（模拟支付与真实支付回调共用）
     *
     * @param order 已支付订单
     */
    private void updateGrouponAfterPay(LitemallOrder order) {
        LitemallGroupon groupon = grouponService.queryByOrderId(order.getId());
        if (groupon == null) {
            return;
        }
        LitemallGrouponRules grouponRules = grouponRulesService.findById(groupon.getRulesId());
        if (grouponRules == null) {
            return;
        }

        // 发起者需要分享图：演示环境没有小程序码服务，直接用商品图兜底
        if (groupon.getGrouponId() == 0 && (groupon.getShareUrl() == null || groupon.getShareUrl().isEmpty())) {
            groupon.setShareUrl(grouponRules.getPicUrl());
        }
        groupon.setStatus(GrouponConstant.STATUS_ON);
        grouponService.updateById(groupon);

        // 有人参团且人数已满，整团置为成团
        if (groupon.getGrouponId() != 0) {
            List<LitemallGroupon> grouponList = grouponService.queryJoinRecord(groupon.getGrouponId());
            if (grouponList.size() >= grouponRules.getDiscountMember() - 1) {
                for (LitemallGroupon grouponActivity : grouponList) {
                    grouponActivity.setStatus(GrouponConstant.STATUS_SUCCEED);
                    grouponService.updateById(grouponActivity);
                }
                LitemallGroupon grouponSource = grouponService.queryById(groupon.getGrouponId());
                if (grouponSource != null) {
                    grouponSource.setStatus(GrouponConstant.STATUS_SUCCEED);
                    grouponService.updateById(grouponSource);
                }
            }
        }
    }

    /**
     * 删除订单
     * <p>
     * 1. 检测当前订单是否可以删除；
     * 2. 删除订单。
     *
     * @param userId 用户ID
     * @param body   订单信息，{ orderId：xxx }
     * @return 订单操作结果
     */
    public Object delete(Integer userId, String body) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        if (orderId == null) {
            return ResponseUtil.badArgument();
        }

        LitemallOrder order = orderService.findById(userId, orderId);
        if (order == null) {
            return ResponseUtil.badArgument();
        }
        if (!order.getUserId().equals(userId)) {
            return ResponseUtil.badArgumentValue();
        }

        OrderHandleOption handleOption = OrderUtil.build(order);
        if (!handleOption.isDelete()) {
            return ResponseUtil.fail(ORDER_INVALID_OPERATION, "订单不能删除");
        }

        // 订单order_status没有字段用于标识删除
        // 而是存在专门的delete字段表示是否删除
        orderService.deleteById(orderId);
        // 售后也同时删除
        aftersaleService.deleteByOrderId(userId, orderId);

        return ResponseUtil.ok();
    }

    /**
     * 待评价订单商品信息
     *
     * @param userId  用户ID
     * @param ogid 订单商品ID
     * @return 待评价订单商品信息
     */
    public Object goods(Integer userId, Integer ogid) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }
        LitemallOrderGoods orderGoods = orderGoodsService.findById(ogid);

        if (orderGoods != null) {
            Integer orderId = orderGoods.getOrderId();
            LitemallOrder order = orderService.findById(orderId);
            if (!order.getUserId().equals(userId)) {
                return ResponseUtil.badArgument();
            }
        }
        return ResponseUtil.ok(orderGoods);
    }

    /**
     * 我的评价列表
     * <p>
     * 按「已收货订单」组织，逐条商品给出是否已评价、已发表的评价内容。
     * 网页版客户端的「待评价 / 我的评价」页面用它替代小程序的独立页面。
     *
     * @param userId   用户ID
     * @param showType 0 全部（含待评价与已评价）；1 仅待评价；2 仅已评价
     * @param page     分页页数（按订单分页）
     * @param limit    分页大小
     * @return 评价列表
     */
    public Object myComments(Integer userId, Integer showType, Integer page, Integer limit) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }
        if (showType == null) {
            showType = 0;
        }
        if (page == null || page < 1) {
            page = 1;
        }
        if (limit == null || limit < 1) {
            limit = 10;
        }

        List<LitemallOrder> receivedOrders = orderService.queryReceived(userId, 500);
        List<Integer> receivedIds = new ArrayList<>(receivedOrders.size());
        for (LitemallOrder o : receivedOrders) {
            receivedIds.add(o.getId());
        }

        // showType=1/2 的过滤条件落在「本订单是否已评价」上，必须先定位订单ID再分页；
        // 否则 PageHelper 先按订单分页、内存里再过滤，会出现 total 有值但当前页为空。
        // 判定依据是订单维度的评价记录（order_id），不再拿商品ID去猜。
        List<Integer> commentedOrderIds = commentService.queryCommentedOrderIds(userId, receivedIds);
        List<Integer> targetIds;
        if (showType == 1) {
            targetIds = orderGoodsService.queryOrderIdsByCommented(receivedIds, true, commentedOrderIds);
        } else if (showType == 2) {
            targetIds = orderGoodsService.queryOrderIdsByCommented(receivedIds, false, commentedOrderIds);
        } else {
            targetIds = receivedIds;
        }
        if (targetIds.isEmpty()) {
            return ResponseUtil.okList(new ArrayList<>(), new ArrayList<LitemallOrder>());
        }

        List<LitemallOrder> orderList = orderService.queryReceivedByIds(userId, targetIds, page, limit, "add_time", "desc");
        if (orderList.isEmpty()) {
            return ResponseUtil.okList(new ArrayList<>(), orderList);
        }

        List<Integer> orderIds = new ArrayList<>(orderList.size());
        for (LitemallOrder o : orderList) {
            orderIds.add(o.getId());
        }
        List<LitemallOrderGoods> allGoods = orderGoodsService.queryByOrderIds(orderIds);
        Map<Integer, List<LitemallOrderGoods>> goodsByOrder = new HashMap<>();
        List<Integer> goodsIds = new ArrayList<>();
        for (LitemallOrderGoods og : allGoods) {
            List<LitemallOrderGoods> bucket = goodsByOrder.get(og.getOrderId());
            if (bucket == null) {
                bucket = new ArrayList<>();
                goodsByOrder.put(og.getOrderId(), bucket);
            }
            bucket.add(og);
            if (og.getGoodsId() != null && !goodsIds.contains(og.getGoodsId())) {
                goodsIds.add(og.getGoodsId());
            }
        }
        // 评价以订单为主体，不再按商品统计评价数（那会引入商品维度的误判），
        // 直接按本页订单ID批量取回评价即可。
        Map<Integer, LitemallComment> commentByOrder = new HashMap<>();
        List<LitemallComment> orderComments = commentService.queryByOrderIds(orderIds);
        if (orderComments != null) {
            for (LitemallComment c : orderComments) {
                if (c == null || c.getOrderId() == null) {
                    continue;
                }
                // add_time 倒序，保留每单最新的一条
                if (!commentByOrder.containsKey(c.getOrderId())) {
                    commentByOrder.put(c.getOrderId(), c);
                }
            }
        }

        List<Map<String, Object>> voList = new ArrayList<>();
        for (LitemallOrder o : orderList) {
            List<LitemallOrderGoods> ogList = goodsByOrder.get(o.getId());
            if (ogList == null || ogList.isEmpty()) {
                continue;
            }
            LitemallComment existing = commentByOrder.get(o.getId());
            // 订单里任一商品挂着评价、或本单已有评价记录，即视为该订单已评价
            boolean orderCommented = existing != null;
            if (!orderCommented) {
                for (LitemallOrderGoods og : ogList) {
                    if (og.getComment() != null && og.getComment() > 0) {
                        orderCommented = true;
                        break;
                    }
                }
            }

            List<Map<String, Object>> items = new ArrayList<>(ogList.size());
            for (LitemallOrderGoods og : ogList) {
                Map<String, Object> item = new HashMap<>();
                item.put("orderGoodsId", og.getId());
                item.put("goodsId", og.getGoodsId());
                item.put("goodsName", og.getGoodsName());
                item.put("picUrl", og.getPicUrl());
                item.put("number", og.getNumber());
                item.put("price", og.getPrice());
                item.put("specifications", og.getSpecifications());
                items.add(item);
            }

            int pending = orderCommented ? 0 : 1;
            int done = orderCommented ? 1 : 0;

            if (showType == 1 && pending == 0) {
                continue;
            }
            if (showType == 2 && done == 0) {
                continue;
            }

            Map<String, Object> vo = new HashMap<>();
            vo.put("orderId", o.getId());
            vo.put("orderSn", o.getOrderSn());
            vo.put("addTime", o.getAddTime());
            vo.put("confirmTime", o.getConfirmTime());
            vo.put("actualPrice", o.getActualPrice());
            vo.put("orderStatusText", OrderUtil.orderStatusText(o));
            vo.put("handleOption", OrderUtil.build(o));
            vo.put("pendingCount", pending);
            vo.put("commentedCount", done);
            // 整单一条评价：已评价时把内容、评分、时间带出来，前端不再按商品分别显示
            vo.put("commented", orderCommented);
            if (existing != null) {
                Map<String, Object> cm = new HashMap<>();
                cm.put("id", existing.getId());
                cm.put("star", existing.getStar());
                cm.put("content", existing.getContent());
                cm.put("addTime", existing.getAddTime());
                cm.put("adminContent", existing.getAdminContent());
                cm.put("picUrls", existing.getPicUrls());
                vo.put("comment", cm);
            }
            vo.put("goodsList", items);
            voList.add(vo);
        }

        return ResponseUtil.okList(voList, orderList);
    }

    /**
     * 评价订单商品
     * <p>
     * 确认商品收货或者系统自动确认商品收货后7天内可以评价，过期不能评价。
     *
     * @param userId 用户ID
     * @param body   订单信息，{ orderId：xxx }
     * @return 订单操作结果
     */
    public Object comment(Integer userId, String body) {
        if (userId == null) {
            return ResponseUtil.unlogin();
        }

        // 评价以「订单」为主体：一笔订单一条评价，覆盖订单里的全部鲜花。
        // 兼容旧入口：仍接受 orderGoodsId（前端从某个商品点进来），据此反查它所属的订单。
        Integer orderId = JacksonUtil.parseInteger(body, "orderId");
        Integer orderGoodsId = JacksonUtil.parseInteger(body, "orderGoodsId");
        if (orderId == null && orderGoodsId != null) {
            LitemallOrderGoods probe = orderGoodsService.findById(orderGoodsId);
            if (probe == null) {
                return ResponseUtil.badArgumentValue();
            }
            orderId = probe.getOrderId();
        }
        if (orderId == null) {
            return ResponseUtil.badArgument();
        }

        LitemallOrder order = orderService.findById(userId, orderId);
        if (order == null) {
            return ResponseUtil.badArgumentValue();
        }
        if (!OrderUtil.isConfirmStatus(order) && !OrderUtil.isAutoConfirmStatus(order)) {
            return ResponseUtil.fail(ORDER_INVALID_OPERATION, "该订单不能评价");
        }
        if (!order.getUserId().equals(userId)) {
            return ResponseUtil.fail(ORDER_INVALID, "该订单不属于当前用户");
        }

        List<LitemallOrderGoods> orderGoodsList = orderGoodsService.queryByOid(orderId);
        if (orderGoodsList.isEmpty()) {
            return ResponseUtil.badArgumentValue();
        }

        // 一个订单只能评价一次：任一商品已挂过评价，或订单上已有归属本单的评价记录。
        for (LitemallOrderGoods og : orderGoodsList) {
            Integer c = og.getComment();
            if (c != null && c > 0) {
                return ResponseUtil.fail(ORDER_COMMENTED, "该订单已评价");
            }
            if (c != null && c == -1) {
                return ResponseUtil.fail(ORDER_COMMENT_EXPIRED, "该订单评价时间已经过期");
            }
        }
        if (commentService.countByOrder(orderId) > 0) {
            return ResponseUtil.fail(ORDER_COMMENTED, "该订单已评价");
        }

        String content = JacksonUtil.parseString(body, "content");
        Integer star = JacksonUtil.parseInteger(body, "star");
        if (star == null || star < 0 || star > 5) {
            return ResponseUtil.badArgumentValue();
        }
        Boolean hasPicture = JacksonUtil.parseBoolean(body, "hasPicture");
        List<String> picUrls = JacksonUtil.parseStringList(body, "picUrls");
        if (hasPicture == null || !hasPicture) {
            picUrls = new ArrayList<>(0);
        }

        // 1. 创建一条订单评价
        // NOTE
        // type=0 且 value_id 取订单里的第一件商品，是为了让鲜花详情页仍能按商品聚合出评价；
        // 真正的评价主体是 order_id，一个订单只会有这一条记录。
        LitemallComment comment = new LitemallComment();
        comment.setUserId(userId);
        comment.setType((byte) 0);
        comment.setValueId(orderGoodsList.get(0).getGoodsId());
        comment.setOrderId(orderId);
        comment.setStar(star.shortValue());
        comment.setContent(content);
        comment.setHasPicture(hasPicture);
        comment.setPicUrls(picUrls.toArray(new String[]{}));
        commentService.save(comment);

        // 2. 把这条评价回填到订单下的全部商品，表示整单已评价
        for (LitemallOrderGoods og : orderGoodsList) {
            og.setComment(comment.getId());
            orderGoodsService.updateById(og);
        }

        // 3. 订单的待评价数量清零
        order.setComments((short) 0);
        if (orderService.updateWithOptimisticLocker(order) == 0) {
            return ResponseUtil.updatedDateExpired();
        }

        Map<String, Object> data = new HashMap<>();
        data.put("commentId", comment.getId());
        data.put("orderId", orderId);
        return ResponseUtil.ok(data);
    }

    /**
     * 取消订单/退款返还优惠券
     * <br/>
     * @param orderId
     * @return void
     * @author Tyson
     * @date 2020/6/8/0008 1:41
     */
    public void releaseCoupon(Integer orderId) {
        List<LitemallCouponUser> couponUsers = couponUserService.findByOid(orderId);
        for (LitemallCouponUser couponUser: couponUsers) {
            // 优惠券状态设置为可使用
            couponUser.setStatus(CouponUserConstant.STATUS_USABLE);
            couponUser.setUpdateTime(LocalDateTime.now());
            couponUserService.update(couponUser);
        }
    }
}