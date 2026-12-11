package org.linlinjava.litemall.db.service;

import org.apache.ibatis.annotations.Param;
import org.linlinjava.litemall.db.dao.GoodsProductMapper;
import org.linlinjava.litemall.db.dao.LitemallGoodsProductMapper;
import org.linlinjava.litemall.db.dao.LitemallGoodsStockMapper;
import org.linlinjava.litemall.db.domain.LitemallGoodsProduct;
import org.linlinjava.litemall.db.domain.LitemallGoodsProductExample;
import org.springframework.stereotype.Service;

import javax.annotation.Resource;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class LitemallGoodsProductService {
    @Resource
    private LitemallGoodsProductMapper litemallGoodsProductMapper;
    @Resource
    private GoodsProductMapper goodsProductMapper;
    @Resource
    private LitemallGoodsStockMapper goodsStockMapper;

    public List<LitemallGoodsProduct> queryByGid(Integer gid) {
        LitemallGoodsProductExample example = new LitemallGoodsProductExample();
        example.or().andGoodsIdEqualTo(gid).andDeletedEqualTo(false);
        return litemallGoodsProductMapper.selectByExample(example);
    }

    public LitemallGoodsProduct findById(Integer id) {
        return litemallGoodsProductMapper.selectByPrimaryKey(id);
    }

    public void deleteById(Integer id) {
        litemallGoodsProductMapper.logicalDeleteByPrimaryKey(id);
    }

    public void add(LitemallGoodsProduct goodsProduct) {
        goodsProduct.setAddTime(LocalDateTime.now());
        goodsProduct.setUpdateTime(LocalDateTime.now());
        litemallGoodsProductMapper.insertSelective(goodsProduct);
    }

    public int count() {
        LitemallGoodsProductExample example = new LitemallGoodsProductExample();
        example.or().andDeletedEqualTo(false);
        return (int) litemallGoodsProductMapper.countByExample(example);
    }

    public void deleteByGid(Integer gid) {
        LitemallGoodsProductExample example = new LitemallGoodsProductExample();
        example.or().andGoodsIdEqualTo(gid);
        litemallGoodsProductMapper.logicalDeleteByExample(example);
    }

    public int addStock(Integer id, Short num){
        return goodsProductMapper.addStock(id, num);
    }

    public int reduceStock(Integer id, Short num){
        return goodsProductMapper.reduceStock(id, num);
    }

    public void updateById(LitemallGoodsProduct product) {
        product.setUpdateTime(LocalDateTime.now());
        litemallGoodsProductMapper.updateByPrimaryKeySelective(product);
    }

    /**
     * 按鲜花汇总库存（后台鲜花列表里直接显示库存用）
     *
     * @param goodsIds 鲜花ID列表
     * @return goodsId -> 库存合计
     */
    public Map<Integer, Integer> sumStockByGoodsIds(List<Integer> goodsIds) {
        Map<Integer, Integer> result = new HashMap<>();
        if (goodsIds == null || goodsIds.isEmpty()) {
            return result;
        }
        List<Map<String, Object>> rows = goodsStockMapper.sumStockByGoodsIds(goodsIds);
        for (Map<String, Object> row : rows) {
            Object goodsId = row.get("goodsId");
            Object total = row.get("total");
            if (goodsId != null) {
                result.put(((Number) goodsId).intValue(), total == null ? 0 : ((Number) total).intValue());
            }
        }
        return result;
    }

    /**
     * 直接修改某个规格货品的库存（不改价格/图片等其它字段）
     *
     * @param productId 货品ID
     * @param number    库存数量（0 表示售空）
     * @return 更新的行数
     */
    public int updateStock(Integer productId, Integer number) {
        return goodsStockMapper.updateStock(productId, number);
    }
}