import request from '@/utils/request'

export function listGoods(query) {
  return request({
    url: '/goods/list',
    method: 'get',
    params: query
  })
}

export function deleteGoods(data) {
  return request({
    url: '/goods/delete',
    method: 'post',
    data
  })
}

export function publishGoods(data) {
  return request({
    url: '/goods/create',
    method: 'post',
    data
  })
}

export function detailGoods(id) {
  return request({
    url: '/goods/detail',
    method: 'get',
    params: { id }
  })
}

export function editGoods(data) {
  return request({
    url: '/goods/update',
    method: 'post',
    data
  })
}

/**
 * 直接修改库存（鲜花列表里的「改库存」，只改库存不动其它字段）
 * @param {Array} data [{ productId, number }]
 */
export function updateGoodsStock(data) {
  return request({
    url: '/goods/stock',
    method: 'post',
    data
  })
}

/**
 * 鲜花上架 / 下架（列表里的「下架」「上架」按钮）
 * @param {Number} id 鲜花ID
 * @param {Boolean} isOnSale true 上架，false 下架
 */
export function updateGoodsOnSale(id, isOnSale) {
  return request({
    url: '/goods/onSale',
    method: 'post',
    data: { id, isOnSale }
  })
}

export function listCatAndBrand() {
  return request({
    url: '/goods/catAndBrand',
    method: 'get'
  })
}
