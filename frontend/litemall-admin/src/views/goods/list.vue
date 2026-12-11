<template>
  <div class="app-container">

    <!-- 查询和其他操作 -->
    <div class="filter-container">
      <el-input v-model="listQuery.goodsId" clearable class="filter-item" style="width: 160px;" :placeholder="$t('goods_list.placeholder.filter_goods_id')" />
      <el-input v-model="listQuery.goodsSn" clearable class="filter-item" style="width: 160px;" :placeholder="$t('goods_list.placeholder.filter_goods_sn')" />
      <el-input v-model="listQuery.name" clearable class="filter-item" style="width: 160px;" :placeholder="$t('goods_list.placeholder.filter_name')" />
      <el-button class="filter-item" type="primary" icon="el-icon-search" @click="handleFilter">{{ $t('app.button.search') }}</el-button>
      <el-button class="filter-item" type="primary" icon="el-icon-edit" @click="handleCreate">{{ $t('app.button.create') }}</el-button>
      <el-button :loading="downloadLoading" class="filter-item" type="primary" icon="el-icon-download" @click="handleDownload">{{ $t('app.button.download') }}</el-button>
      <el-button class="filter-item" type="danger" icon="el-icon-delete" :disabled="batchDeleteArr.length === 0" @click="handleDeleteRows">{{ $t('app.button.batch_delete') }}</el-button>
    </div>

    <!-- 查询结果 -->
    <el-table v-loading="listLoading" :data="list" :element-loading-text="$t('app.message.list_loading')" border fit highlight-current-row @selection-change="handleSelectionChange">
      <el-table-column type="expand">
        <template slot-scope="props">
          <el-form label-position="left" class="table-expand">
            <el-form-item :label="$t('goods_list.table.goods_sn')">
              <span>{{ props.row.goodsSn }}</span>
            </el-form-item>
            <el-form-item :label="$t('goods_list.table.gallery')">
              <el-image v-for="pic in props.row.gallery" :key="pic" :src="pic" class="gallery" :preview-src-list="props.row.gallery" style="width: 40px; height: 40px" />
            </el-form-item>
            <el-form-item :label="$t('goods_list.table.brief')">
              <span>{{ props.row.brief }}</span>
            </el-form-item>
            <el-form-item :label="$t('goods_list.table.unit')">
              <span>{{ props.row.unit }}</span>
            </el-form-item>
            <el-form-item :label="$t('goods_list.table.keywords')">
              <span>{{ props.row.keywords }}</span>
            </el-form-item>
            <el-form-item :label="$t('goods_list.table.category_id')">
              <span>{{ props.row.categoryId }}</span>
            </el-form-item>
            <el-form-item :label="$t('goods_list.table.brand_id')">
              <span>{{ props.row.brandId }}</span>
            </el-form-item>

          </el-form>
        </template>
      </el-table-column>
      <el-table-column type="selection" width="55" />
      <el-table-column align="center" :label="$t('goods_list.table.id')" prop="id" />

      <el-table-column align="center" min-width="100" :label="$t('goods_list.table.name')" prop="name" />

      <el-table-column align="center" property="iconUrl" :label="$t('goods_list.table.pic_url')">
        <template slot-scope="scope">
          <el-image :src="thumbnail(scope.row.picUrl)" :preview-src-list="toPreview(scope.row, scope.row.picUrl)" style="width: 40px; height: 40px" />
        </template>
      </el-table-column>

      <el-table-column align="center" property="iconUrl" :label="$t('goods_list.table.share_url')">
        <template slot-scope="scope">
          <!-- 没有分享图时不要渲染空的 img 标签（空 src 会被浏览器当成加载失败） -->
          <img v-if="scope.row.shareUrl" :src="scope.row.shareUrl" width="40">
          <span v-else>-</span>
        </template>
      </el-table-column>

      <el-table-column align="center" :label="$t('goods_list.table.detail')" prop="detail">
        <template slot-scope="scope">
          <el-dialog :visible.sync="detailDialogVisible" :title="$t('goods_list.dialog.detail')">
            <div class="goods-detail-box" v-html="goodsDetail" />
          </el-dialog>
          <el-button type="primary" size="mini" @click="showDetail(scope.row.detail)">{{ $t('app.button.view') }}</el-button>
        </template>
      </el-table-column>

      <el-table-column align="center" :label="$t('goods_list.table.counter_price')" prop="counterPrice" />

      <el-table-column align="center" :label="$t('goods_list.table.retail_price')" prop="retailPrice" />

      <!-- 库存：列表里直接看、直接改，不用进编辑页 -->
      <el-table-column align="center" label="库存" width="110">
        <template slot-scope="scope">
          <div class="stock-cell">
            <b :class="{ zero: stockOf(scope.row.id) === 0 }">{{ stockOf(scope.row.id) }}</b>
            <el-button type="text" size="mini" @click="handleStock(scope.row)">改库存</el-button>
          </div>
        </template>
      </el-table-column>

      <el-table-column align="center" :label="$t('goods_list.table.is_new')" prop="isNew">
        <template slot-scope="scope">
          <el-tag :type="scope.row.isNew ? 'success' : 'error' ">{{ $t(scope.row.isNew ? 'goods_list.value.is_new_true' : 'goods_list.value.is_new_false') }}</el-tag>
        </template>
      </el-table-column>

      <el-table-column align="center" :label="$t('goods_list.table.is_hot')" prop="isHot">
        <template slot-scope="scope">
          <el-tag :type="scope.row.isHot ? 'success' : 'error' ">{{ $t(scope.row.isHot ? 'goods_list.value.is_hot_true' : 'goods_list.value.is_hot_false') }}</el-tag>
        </template>
      </el-table-column>

      <el-table-column align="center" :label="$t('goods_list.table.is_on_sale')" prop="isOnSale">
        <template slot-scope="scope">
          <el-tag :type="scope.row.isOnSale ? 'success' : 'error' ">{{ $t(scope.row.isOnSale ? 'goods_list.value.is_on_sale_true' : 'goods_list.value.is_on_sale_false') }}</el-tag>
        </template>
      </el-table-column>

      <el-table-column align="center" :label="$t('goods_list.table.actions')" width="260" class-name="small-padding fixed-width">
        <template slot-scope="scope">
          <el-button type="primary" size="mini" @click="handleUpdate(scope.row)">{{ $t('app.button.edit') }}</el-button>
          <el-button v-if="scope.row.isOnSale" type="warning" size="mini" @click="handleOffline(scope.row)">下架</el-button>
          <el-button v-else type="success" size="mini" @click="handleOnline(scope.row)">上架</el-button>
          <el-button type="danger" size="mini" @click="handleDelete(scope.row)">{{ $t('app.button.delete') }}</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total>0" :total="total" :page.sync="listQuery.page" :limit.sync="listQuery.limit" @pagination="getList" />

    <!-- 改库存弹窗：按规格分别改库存，保存后列表库存立即刷新 -->
    <el-dialog :visible.sync="stockDialogVisible" title="修改库存" width="520px">
      <div v-loading="stockLoading" style="min-height: 80px">
        <p class="stock-line">
          <b>{{ stockGoods.name }}</b>
          <span class="sub">共 {{ stockForm.length }} 个规格</span>
        </p>
        <el-table :data="stockForm" border size="mini">
          <el-table-column label="规格">
            <template slot-scope="scope">
              {{ (scope.row.specifications || []).join(' / ') }}
            </template>
          </el-table-column>
          <el-table-column label="库存数量" width="190" align="center">
            <template slot-scope="scope">
              <el-input-number v-model="scope.row.number" :min="0" :max="999999" :precision="0" :step="1" size="mini" style="width: 148px" />
            </template>
          </el-table-column>
        </el-table>
        <p class="stock-line sub">库存为 0 表示该规格售空，客户端会显示「鲜花已售空」。</p>
      </div>
      <div slot="footer" class="dialog-footer">
        <el-button @click="stockDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="stockSaving" @click="saveStock">保存</el-button>
      </div>
    </el-dialog>

    <el-tooltip placement="top" :content="$t('app.tooltip.back_to_top')">
      <back-to-top :visibility-height="100" />
    </el-tooltip>

  </div>
</template>

<style>
  .table-expand {
    font-size: 0;
    padding-left: 60px;
  }
  .table-expand label {
    width: 100px;
    color: #99a9bf;
  }
  .table-expand .el-form-item {
    margin-right: 0;
    margin-bottom: 0;
  }
  .gallery {
    width: 80px;
    margin-right: 10px;
  }
  .goods-detail-box img {
    width: 100%;
  }
  .stock-line {
    margin: 0 0 10px;
    font-size: 13px;
    color: #333;
  }
  .stock-line .sub {
    margin-left: 8px;
    color: #99a9bf;
    font-size: 12px;
    font-weight: normal;
  }
  .stock-cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 1.35;
  }
  .stock-cell b {
    font-size: 15px;
    color: #c2456a;
  }
  .stock-cell b.zero {
    color: #f56c6c;
  }
</style>

<script>
import { listGoods, deleteGoods, detailGoods, updateGoodsStock, updateGoodsOnSale } from '@/api/goods'
import BackToTop from '@/components/BackToTop'
import Pagination from '@/components/Pagination' // Secondary package based on el-pagination
import { thumbnail, toPreview } from '@/utils/index'

export default {
  name: 'GoodsList',
  components: { BackToTop, Pagination },
  data() {
    return {
      batchDeleteArr: [],
      thumbnail,
      toPreview,
      list: [],
      total: 0,
      listLoading: true,
      listQuery: {
        page: 1,
        limit: 20,
        goodsSn: undefined,
        name: undefined,
        sort: 'add_time',
        order: 'desc'
      },
      goodsDetail: '',
      detailDialogVisible: false,
      downloadLoading: false,
      /* 鲜花ID -> 库存合计（后台接口返回，列表里直接展示） */
      stockMap: {},
      /* 改库存弹窗 */
      stockDialogVisible: false,
      stockLoading: false,
      stockSaving: false,
      stockGoods: {},
      stockForm: []
    }
  },
  created() {
    this.getList()
  },
  methods: {
    getList() {
      this.listLoading = true
      listGoods(this.listQuery).then(response => {
        this.list = response.data.data.list
        this.total = response.data.data.total
        this.stockMap = response.data.data.stockMap || {}
        this.listLoading = false
      }).catch(() => {
        this.list = []
        this.total = 0
        this.stockMap = {}
        this.listLoading = false
      })
    },
    /* 列表里的库存数（各规格合计） */
    stockOf(goodsId) {
      const total = this.stockMap[goodsId]
      return (total === undefined || total === null) ? '-' : total
    },
    /* 打开改库存弹窗：读该鲜花的各规格库存 */
    handleStock(row) {
      this.stockGoods = row
      this.stockForm = []
      this.stockDialogVisible = true
      this.stockLoading = true
      detailGoods(row.id).then(response => {
        const products = (response.data.data && response.data.data.products) || []
        this.stockForm = products.map(p => ({
          productId: p.id,
          specifications: p.specifications,
          number: p.number
        }))
        this.stockLoading = false
      }).catch(() => {
        this.stockLoading = false
        this.$notify.error({ title: '失败', message: '读取库存失败' })
      })
    },
    /* 保存库存 */
    saveStock() {
      const items = this.stockForm.map(i => ({ productId: i.productId, number: i.number }))
      this.stockSaving = true
      updateGoodsStock(items).then(() => {
        this.stockSaving = false
        this.stockDialogVisible = false
        this.$notify.success({ title: '成功', message: '库存已更新' })
        this.getList()
      }).catch(response => {
        this.stockSaving = false
        const msg = (response && response.data && response.data.errmsg) || '保存失败'
        this.$notify.error({ title: '失败', message: msg })
      })
    },
    handleFilter() {
      this.listQuery.page = 1
      this.getList()
    },
    handleCreate() {
      this.$router.push({ path: '/goods/create' })
    },
    handleUpdate(row) {
      this.$router.push({ path: '/goods/edit', query: { id: row.id }})
    },
    /* 下架：客户端不再展示、不可下单 */
    handleOffline(row) {
      this.$confirm('确定下架鲜花「' + row.name + '」吗？下架后客户端将无法购买。', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning',
        center: true
      }).then(() => {
        updateGoodsOnSale(row.id, false).then(() => {
          this.$notify.success({ title: '成功', message: '鲜花已下架' })
          this.getList()
        }).catch(response => {
          this.$notify.error({
            title: '失败',
            message: (response && response.data && response.data.errmsg) || '操作失败'
          })
        })
      }).catch(() => {})
    },
    /* 上架：恢复销售 */
    handleOnline(row) {
      updateGoodsOnSale(row.id, true).then(() => {
        this.$notify.success({ title: '成功', message: '鲜花已上架' })
        this.getList()
      }).catch(response => {
        this.$notify.error({
          title: '失败',
          message: (response && response.data && response.data.errmsg) || '操作失败'
        })
      })
    },
    showDetail(detail) {
      this.goodsDetail = detail
      this.detailDialogVisible = true
    },
    handleDelete(row) {
      this.$confirm('确定删除?', '警告', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning',
        center: true
      }).then(() => {
        deleteGoods(row).then(response => {
          this.$notify.success({
            title: '成功',
            message: '删除成功'
          })
          this.getList()
        }).catch(response => {
          this.$notify.error({
            title: '失败',
            message: response.data.errmsg
          })
        })
      }).catch(() => {})
    },
    handleSelectionChange(val) {
      console.log(val)
      this.batchDeleteArr = val
    },
    handleDeleteRows() {
      this.batchDeleteArr.forEach(row => this.handleDeleteEachRow(row))
      this.getList()
    },
    handleDeleteEachRow(row) {
      deleteGoods(row).then(response => {
        this.$notify.success({
          title: '成功',
          message: '删除成功'
        })
      }).catch(response => {
        this.$notify.error({
          title: '失败',
          message: response.data.errmsg
        })
      })
    },
    handleDownload() {
      this.downloadLoading = true
      import('@/vendor/Export2Excel').then(excel => {
        const tHeader = ['商品ID', '商品编号', '名称', '专柜价格', '当前价格', '是否新品', '是否热品', '是否在售', '首页主图', '宣传图片列表', '商品介绍', '详细介绍', '商品图片', '商品单位', '关键字', '类目ID', '品牌商ID']
        const filterVal = ['id', 'goodsSn', 'name', 'counterPrice', 'retailPrice', 'isNew', 'isHot', 'isOnSale', 'listPicUrl', 'gallery', 'brief', 'detail', 'picUrl', 'goodsUnit', 'keywords', 'categoryId', 'brandId']
        excel.export_json_to_excel2(tHeader, this.list, filterVal, '商品信息')
        this.downloadLoading = false
      })
    }
  }
}
</script>
