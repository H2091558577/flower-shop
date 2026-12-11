package org.linlinjava.litemall.db.dao;

import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.util.List;
import java.util.Map;

/**
 * 库存相关的简易查询（后台列表里直接看库存、直接改库存用）。
 * <p>
 * 没有走 MyBatis 代码生成，直接用注解写 SQL。
 */
public interface LitemallGoodsStockMapper {

    /** 按鲜花汇总库存：goodsId -> 库存合计 */
    @Select({"<script>",
            "SELECT goods_id AS goodsId, SUM(number) AS total",
            "FROM litemall_goods_product",
            "WHERE deleted = 0 AND goods_id IN",
            "<foreach item='id' collection='goodsIds' open='(' separator=',' close=')'>#{id}</foreach>",
            "GROUP BY goods_id",
            "</script>"})
    List<Map<String, Object>> sumStockByGoodsIds(@Param("goodsIds") List<Integer> goodsIds);

    /** 全部鲜花的库存合计（不分页时用不到，留作备用） */
    @Select("SELECT goods_id AS goodsId, SUM(number) AS total FROM litemall_goods_product WHERE deleted = 0 GROUP BY goods_id")
    List<Map<String, Object>> sumStockAll();

    /** 直接改某个规格货品的库存 */
    @Update("UPDATE litemall_goods_product SET number = #{number,jdbcType=INTEGER}, update_time = NOW() "
            + "WHERE id = #{productId,jdbcType=INTEGER} AND deleted = 0")
    int updateStock(@Param("productId") Integer productId, @Param("number") Integer number);
}
