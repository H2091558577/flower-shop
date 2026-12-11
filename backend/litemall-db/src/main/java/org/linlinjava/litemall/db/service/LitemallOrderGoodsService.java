package org.linlinjava.litemall.db.service;

import com.github.pagehelper.PageHelper;
import org.linlinjava.litemall.db.dao.LitemallOrderGoodsMapper;
import org.linlinjava.litemall.db.domain.LitemallOrderGoods;
import org.linlinjava.litemall.db.domain.LitemallOrderGoodsExample;
import org.springframework.stereotype.Service;

import javax.annotation.Resource;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class LitemallOrderGoodsService {
    @Resource
    private LitemallOrderGoodsMapper orderGoodsMapper;

    public int add(LitemallOrderGoods orderGoods) {
        orderGoods.setAddTime(LocalDateTime.now());
        orderGoods.setUpdateTime(LocalDateTime.now());
        return orderGoodsMapper.insertSelective(orderGoods);
    }

    public List<LitemallOrderGoods> queryByOid(Integer orderId) {
        LitemallOrderGoodsExample example = new LitemallOrderGoodsExample();
        example.or().andOrderIdEqualTo(orderId).andDeletedEqualTo(false);
        return orderGoodsMapper.selectByExample(example);
    }

    public LitemallOrderGoods findById(Integer id) {
        return orderGoodsMapper.selectByPrimaryKey(id);
    }

    public void updateById(LitemallOrderGoods orderGoods) {
        orderGoods.setUpdateTime(LocalDateTime.now());
        orderGoodsMapper.updateByPrimaryKeySelective(orderGoods);
    }

    public Short getComments(Integer orderId) {
        LitemallOrderGoodsExample example = new LitemallOrderGoodsExample();
        example.or().andOrderIdEqualTo(orderId).andDeletedEqualTo(false);
        long count = orderGoodsMapper.countByExample(example);
        return (short) count;
    }

    public boolean checkExist(Integer goodsId) {
        LitemallOrderGoodsExample example = new LitemallOrderGoodsExample();
        example.or().andGoodsIdEqualTo(goodsId).andDeletedEqualTo(false);
        return orderGoodsMapper.countByExample(example) != 0;
    }

    public void deleteByOrderId(Integer orderId) {
        LitemallOrderGoodsExample example = new LitemallOrderGoodsExample();
        example.or().andOrderIdEqualTo(orderId).andDeletedEqualTo(false);
        orderGoodsMapper.logicalDeleteByExample(example);
    }

    /**
     * 批量按订单ID查询订单商品，供「待评价」列表一次取回多个订单的商品（避免 N+1 查询）。
     *
     * @param orderIds 订单ID集合
     * @return 这些订单下的全部订单商品
     */
    public List<LitemallOrderGoods> queryByOrderIds(List<Integer> orderIds) {
        if (orderIds == null || orderIds.isEmpty()) {
            return new ArrayList<>();
        }
        LitemallOrderGoodsExample example = new LitemallOrderGoodsExample();
        example.or().andOrderIdIn(orderIds).andDeletedEqualTo(false);
        return orderGoodsMapper.selectByExample(example);
    }

    public List<LitemallOrderGoods> queryByGoodsId(Integer goodsId) {
        if (goodsId == null) {
            return new ArrayList<>();
        }
        PageHelper.clearPage();
        LitemallOrderGoodsExample example = new LitemallOrderGoodsExample();
        example.or().andGoodsIdEqualTo(goodsId).andDeletedEqualTo(false);
        return orderGoodsMapper.selectByExample(example);
    }

    /**
     * 在给定订单集合中，按「是否已评价」筛出订单ID。
     * <p>
     * 订单商品的 comment 字段：0 可评价、大于 0 已发表评价、-1 评价窗口已过。
     * 「我的评价」要区分待评价 / 已评价，必须先定位订单再分页，
     * 否则会出现 total 有值但当前页为空。
     *
     * @param orderIds 候选订单ID（一般是已收货订单）
     * @param pending  true 取还有未评价商品的订单；false 取已有评价记录的订单
     * @return 命中的订单ID（去重）
     */
    public List<Integer> queryOrderIdsByCommented(List<Integer> orderIds, boolean pending) {
        return queryOrderIdsByCommented(orderIds, pending, null);
    }

    /**
     * 同上，额外接受「已经发表过订单评价的订单ID」参与判定。
     * <p>
     * 评价以订单为主体，order_id 是权威依据；订单商品的 comment 字段只是缓存标记，
     * 两者取并集，避免历史数据只回填了其中一边导致列表口径不一致。
     *
     * @param commentedOrderIds 已有评价记录的订单ID，可为空
     */
    public List<Integer> queryOrderIdsByCommented(List<Integer> orderIds, boolean pending, List<Integer> commentedOrderIds) {
        List<Integer> hit = new ArrayList<>();
        if (orderIds == null || orderIds.isEmpty()) {
            return hit;
        }
        // 上一个查询（例如按 cap 分页取已收货订单）可能把 PageHelper 的分页参数
        // 留在 ThreadLocal 里，这里先清掉，否则本次全量查询会被悄悄截成一页。
        PageHelper.clearPage();
        Map<Integer, Boolean> byOrder = new LinkedHashMap<>();
        for (LitemallOrderGoods og : queryByOrderIds(orderIds)) {
            Integer c = og.getComment();
            // 评价以订单为主体：本单任一商品挂着 comment>0 即整单已评价。
            // 注意不能再拿「该用户评价过这件商品」来判定 —— 那是按商品记账时代的兜底，
            // 现在会把别的订单的历史评价误算到本单上，导致待评价列表恒为空。
            boolean commented = (c != null && c > 0)
                    || (commentedOrderIds != null && commentedOrderIds.contains(og.getOrderId()));
            byOrder.put(og.getOrderId(), commented);
        }
        for (Map.Entry<Integer, Boolean> e : byOrder.entrySet()) {
            if (pending ? !e.getValue() : e.getValue()) {
                hit.add(e.getKey());
            }
        }
        return hit;
    }
}
