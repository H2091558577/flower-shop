package org.linlinjava.litemall.admin.dto;

/**
 * 后台「鲜花列表 → 改库存」提交的单条库存。
 */
public class GoodsStockItem {
    /** 规格货品ID（litemall_goods_product.id） */
    private Integer productId;
    /** 库存数量 */
    private Integer number;

    public Integer getProductId() {
        return productId;
    }

    public void setProductId(Integer productId) {
        this.productId = productId;
    }

    public Integer getNumber() {
        return number;
    }

    public void setNumber(Integer number) {
        this.number = number;
    }
}
