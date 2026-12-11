package org.linlinjava.litemall.db.service;

import com.github.pagehelper.PageHelper;
import org.linlinjava.litemall.db.dao.LitemallCommentMapper;
import org.linlinjava.litemall.db.domain.LitemallComment;
import org.linlinjava.litemall.db.domain.LitemallCommentExample;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import javax.annotation.Resource;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class LitemallCommentService {
    @Resource
    private LitemallCommentMapper commentMapper;

    public List<LitemallComment> queryGoodsByGid(Integer id, int offset, int limit) {
        LitemallCommentExample example = new LitemallCommentExample();
        example.setOrderByClause(LitemallComment.Column.addTime.desc());
        example.or().andValueIdEqualTo(id).andTypeEqualTo((byte) 0).andDeletedEqualTo(false);
        PageHelper.startPage(offset, limit);
        return commentMapper.selectByExample(example);
    }

    public List<LitemallComment> query(Byte type, Integer valueId, Integer showType, Integer offset, Integer limit) {
        LitemallCommentExample example = new LitemallCommentExample();
        example.setOrderByClause(LitemallComment.Column.addTime.desc());
        if (showType == 0) {
            example.or().andValueIdEqualTo(valueId).andTypeEqualTo(type).andDeletedEqualTo(false);
        } else if (showType == 1) {
            example.or().andValueIdEqualTo(valueId).andTypeEqualTo(type).andHasPictureEqualTo(true).andDeletedEqualTo(false);
        } else {
            throw new RuntimeException("showType不支持");
        }
        PageHelper.startPage(offset, limit);
        return commentMapper.selectByExample(example);
    }

    public int count(Byte type, Integer valueId, Integer showType) {
        LitemallCommentExample example = new LitemallCommentExample();
        if (showType == 0) {
            example.or().andValueIdEqualTo(valueId).andTypeEqualTo(type).andDeletedEqualTo(false);
        } else if (showType == 1) {
            example.or().andValueIdEqualTo(valueId).andTypeEqualTo(type).andHasPictureEqualTo(true).andDeletedEqualTo(false);
        } else {
            throw new RuntimeException("showType不支持");
        }
        return (int) commentMapper.countByExample(example);
    }

    public int save(LitemallComment comment) {
        comment.setAddTime(LocalDateTime.now());
        comment.setUpdateTime(LocalDateTime.now());
        return commentMapper.insertSelective(comment);
    }

    public List<LitemallComment> querySelective(String userId, String valueId, Integer page, Integer size, String sort, String order) {
        LitemallCommentExample example = new LitemallCommentExample();
        LitemallCommentExample.Criteria criteria = example.createCriteria();

        // type=2 是订单商品回复，这里过滤
        criteria.andTypeNotEqualTo((byte) 2);

        if (!StringUtils.isEmpty(userId)) {
            criteria.andUserIdEqualTo(Integer.valueOf(userId));
        }
        if (!StringUtils.isEmpty(valueId)) {
            criteria.andValueIdEqualTo(Integer.valueOf(valueId)).andTypeEqualTo((byte) 0);
        }
        criteria.andDeletedEqualTo(false);

        if (!StringUtils.isEmpty(sort) && !StringUtils.isEmpty(order)) {
            example.setOrderByClause(sort + " " + order);
        }

        PageHelper.startPage(page, size);
        return commentMapper.selectByExample(example);
    }

    public void deleteById(Integer id) {
        commentMapper.logicalDeleteByPrimaryKey(id);
    }

    public LitemallComment findById(Integer id) {
        return commentMapper.selectByPrimaryKey(id);
    }

    public int updateById(LitemallComment comment) {
        return commentMapper.updateByPrimaryKeySelective(comment);
    }

    /**
     * 当前用户发表过评价的商品ID（type=0）。
     * 「我的评价」筛选订单时必须用与列表渲染相同的口径，否则会出现
     * total 有值但当前页为空。
     *
     * @param userId 用户ID
     * @return 商品ID列表（去重）
     */
    public List<Integer> queryGoodsIdsByUser(Integer userId) {
        List<Integer> ids = new ArrayList<>();
        if (userId == null) {
            return ids;
        }
        PageHelper.clearPage();
        LitemallCommentExample example = new LitemallCommentExample();
        example.or().andUserIdEqualTo(userId).andTypeEqualTo((byte) 0).andDeletedEqualTo(false);
        List<LitemallComment> rows = commentMapper.selectByExampleSelective(example,
                LitemallComment.Column.valueId);
        if (rows == null) {
            return ids;
        }
        for (LitemallComment comment : rows) {
            if (comment == null) {
                continue;
            }
            Integer valueId = comment.getValueId();
            if (valueId != null && !ids.contains(valueId)) {
                ids.add(valueId);
            }
        }
        return ids;
    }

    /**
     * 在候选订单中，找出当前用户已经发表过订单评价的那些。
     * <p>
     * 「我的评价」按待评价 / 已评价筛选时的权威依据：评价以订单为主体，
     * 直接看 litemall_comment.order_id，不再用商品ID反推（那会把别的订单的
     * 历史评价误算到本单上）。
     *
     * @param userId   用户ID
     * @param orderIds 候选订单ID
     * @return 已评价的订单ID（去重）
     */
    public List<Integer> queryCommentedOrderIds(Integer userId, List<Integer> orderIds) {
        List<Integer> hit = new ArrayList<>();
        if (userId == null || orderIds == null || orderIds.isEmpty()) {
            return hit;
        }
        PageHelper.clearPage();
        LitemallCommentExample example = new LitemallCommentExample();
        example.or().andUserIdEqualTo(userId).andOrderIdIn(orderIds).andDeletedEqualTo(false);
        // 只 select 单列时，整列为 NULL 的行 MyBatis 会映射成 null 对象，必须跳过。
        List<LitemallComment> rows = commentMapper.selectByExampleSelective(example,
                LitemallComment.Column.orderId);
        if (rows == null) {
            return hit;
        }
        for (LitemallComment comment : rows) {
            if (comment == null) {
                continue;
            }
            Integer orderId = comment.getOrderId();
            if (orderId != null && orderId > 0 && !hit.contains(orderId)) {
                hit.add(orderId);
            }
        }
        return hit;
    }

    /**
     * 某订单已发表的评价条数。
     * <p>
     * 本项目按「一个订单一条评价」组织，这里用于提交前的重复校验与列表展示。
     *
     * @param orderId 订单ID
     * @return 评价条数
     */
    public int countByOrder(Integer orderId) {
        if (orderId == null) {
            return 0;
        }
        PageHelper.clearPage();
        LitemallCommentExample example = new LitemallCommentExample();
        example.or().andOrderIdEqualTo(orderId).andDeletedEqualTo(false);
        return (int) commentMapper.countByExample(example);
    }

    /**
     * 某订单的评价记录（正常只有一条）。
     *
     * @param orderId 订单ID
     * @return 评价列表，按时间倒序
     */
    public List<LitemallComment> queryByOrder(Integer orderId) {
        if (orderId == null) {
            return new ArrayList<>();
        }
        PageHelper.clearPage();
        LitemallCommentExample example = new LitemallCommentExample();
        example.setOrderByClause(LitemallComment.Column.addTime.desc());
        example.or().andOrderIdEqualTo(orderId).andDeletedEqualTo(false);
        return commentMapper.selectByExample(example);
    }

    /**
     * 批量按订单ID查询评价，供「我的评价」列表一次取回多笔订单的评价内容（避免 N+1 查询）。
     *
     * @param orderIds 订单ID集合
     * @return 评价列表
     */
    public List<LitemallComment> queryByOrderIds(List<Integer> orderIds) {
        if (orderIds == null || orderIds.isEmpty()) {
            return new ArrayList<>();
        }
        LitemallCommentExample example = new LitemallCommentExample();
        example.setOrderByClause(LitemallComment.Column.addTime.desc());
        example.or().andOrderIdIn(orderIds).andDeletedEqualTo(false);
        return commentMapper.selectByExample(example);
    }

    /**
     * 批量统计当前用户在若干商品下发表的评价条数。
     * <p>
     * 「我的评价」列表要区分「待评价 / 已评价」：订单商品的 comment 字段只在
     * 走 /wx/order/comment 评价时才更新，用户也可能通过 /wx/comment/post 直接评价商品，
     * 因此这里按真实评价记录统计，而不是只看订单商品标记。
     *
     * @param userId   用户ID
     * @param goodsIds 商品ID集合（评价的 valueId，type=0）
     * @return key 为商品ID，value 为该用户的评价条数
     */
    public Map<Integer, Integer> countByUserAndGoods(Integer userId, List<Integer> goodsIds) {
        Map<Integer, Integer> result = new HashMap<>();
        if (userId == null || goodsIds == null || goodsIds.isEmpty()) {
            return result;
        }
        // 先清掉可能残留的分页参数，避免统计只覆盖到一页。
        PageHelper.clearPage();
        LitemallCommentExample example = new LitemallCommentExample();
        example.or().andUserIdEqualTo(userId).andValueIdIn(goodsIds)
                .andTypeEqualTo((byte) 0).andDeletedEqualTo(false);
        List<LitemallComment> rows = commentMapper.selectByExampleSelective(example,
                LitemallComment.Column.valueId);
        if (rows == null) {
            return result;
        }
        for (LitemallComment comment : rows) {
            // 只 select 单列时全 NULL 行会映射成 null 对象
            if (comment == null) {
                continue;
            }
            Integer goodsId = comment.getValueId();
            if (goodsId == null) {
                continue;
            }
            Integer count = result.get(goodsId);
            result.put(goodsId, count == null ? 1 : count + 1);
        }
        return result;
    }
}
