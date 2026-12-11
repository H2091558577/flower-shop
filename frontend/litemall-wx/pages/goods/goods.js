var app = getApp();
var WxParse = require('../../lib/wxParse/wxParse.js');
var util = require('../../utils/util.js');
var api = require('../../config/api.js');
var user = require('../../utils/user.js');

Page({
  data: {
    canShare: false,
    id: 0,
    goods: {},
    groupon: [], //该商品支持的团购规格
    grouponLink: {}, //参与的团购
    attribute: [],
    issueList: [],
    comment: [],
    brand: {},
    specificationList: [],
    productList: [],
    relatedGoods: [],
    cartGoodsCount: 0,
    userHasCollect: 0,
    number: 1,
    tmpPicUrl: '',
    checkedSpecText: '规格数量选择',
    tmpSpecText: '请选择规格数量',
    checkedSpecPrice: 0,
    openAttr: false,
    openShare: false,
    collect: false,
    shareImage: '',
    isGroupon: false, //标识是否是一个参团购买
    soldout: false,
    canWrite: false, //用户是否获取了保存相册的权限
    stock: -1, //当前规格的库存：-1 表示还没选规格，0 表示售空
    stockTotal: 0, //所有规格库存合计（没选规格时展示）
    sold: 0, //该鲜花已售数量
  },

  // 页面分享
  onShareAppMessage: function() {
    let that = this;
    return {
      title: that.data.goods.name,
      desc: '唯爱与美食不可辜负',
      path: '/pages/index/index?goodId=' + this.data.id
    }
  },

  shareFriendOrCircle: function() {
    //var that = this;
    if (this.data.openShare === false) {
      this.setData({
        openShare: !this.data.openShare
      });
    } else {
      return false;
    }
  },
  handleSetting: function(e) {
      var that = this;
      // console.log(e)
      if (!e.detail.authSetting['scope.writePhotosAlbum']) {
          wx.showModal({
              title: '警告',
              content: '不授权无法保存',
              showCancel: false
          })
          that.setData({
              canWrite: false
          })
      } else {
          wx.showToast({
              title: '保存成功'
          })
          that.setData({
              canWrite: true
          })
      }
  },
  // 保存分享图
  saveShare: function() {
    let that = this;
    wx.downloadFile({
      url: that.data.shareImage,
      success: function(res) {
        console.log(res)
        wx.saveImageToPhotosAlbum({
          filePath: res.tempFilePath,
          success: function(res) {
            wx.showModal({
              title: '生成海报成功',
              content: '海报已成功保存到相册，可以分享到朋友圈了',
              showCancel: false,
              confirmText: '好的',
              confirmColor: '#a78845',
              success: function(res) {
                if (res.confirm) {
                  console.log('用户点击确定');
                }
              }
            })
          },
          fail: function(res) {
            console.log('fail')
          }
        })
      },
      fail: function() {
        console.log('fail')
      }
    })
  },

  // 从分享的团购进入
  getGrouponInfo: function(grouponId) {
    let that = this;
    util.request(api.GroupOnJoin, {
      grouponId: grouponId
    }).then(function(res) {
      if (res.errno === 0 && res.data && res.data.goods) {
        that.setData({
          grouponLink: res.data.groupon,
          id: res.data.goods.id
        });
        //获取商品详情
        that.getGoodsInfo();
      } else {
        util.showErrorToast(res.errmsg || '该拼团已结束');
        wx.navigateBack({ delta: 1 });
      }
    }).catch(function() {
      util.showErrorToast('拼团信息加载失败');
    });
  },

  // 获取商品信息（接口偶发失败时自动重试一次，再失败给出提示，避免页面白屏）
  getGoodsInfo: function() {
    this.loadGoodsInfo(0);
  },

  loadGoodsInfo: function(attempt) {
    let that = this;
    util.request(api.GoodsDetail, {
      id: that.data.id
    }).then(function(res) {
      if (res.errno === 0 && res.data && res.data.info) {
        that.renderGoodsInfo(res.data);
        return;
      }
      // 后端返回业务错误（如商品已下架）时不再重试
      if (res.errno !== 0) {
        util.showErrorToast(res.errmsg || '商品信息加载失败');
      } else if (attempt < 1) {
        setTimeout(function() {
          that.loadGoodsInfo(attempt + 1);
        }, 500);
      } else {
        util.showErrorToast('商品信息加载失败，请稍后重试');
      }
    }).catch(function() {
      if (attempt < 1) {
        setTimeout(function() {
          that.loadGoodsInfo(attempt + 1);
        }, 500);
      } else {
        util.showErrorToast('网络异常，商品信息加载失败');
      }
    });
  },

  renderGoodsInfo: function(data) {
    let that = this;
    let _specificationList = data.specificationList || [];
    let _productList = data.productList || [];
    // 规格/货品接口偶尔返回空数组，这里做兜底，避免 productList[0].url 抛异常导致整页空白
    let _tmpPicUrl = (_productList[0] && _productList[0].url) || (data.info && data.info.picUrl) || '';

    if (_specificationList.length == 1 && _specificationList[0].valueList
      && _specificationList[0].valueList.length == 1) {
      _specificationList[0].valueList[0].checked = true
      that.setData({
        checkedSpecText: _specificationList[0].valueList[0].value,
        tmpSpecText: '已选择：' + _specificationList[0].valueList[0].value,
        stock: (_productList[0] && _productList[0].number) || 0
      });
    }
    data.info.path = "pages/goods/goods?id=" + that.data.id

    that.setData({
      goods: data.info,
      attribute: data.attribute || [],
      issueList: data.issue || [],
      comment: data.comment || {},
      brand: data.brand || {},
      specificationList: _specificationList,
      productList: _productList,
      userHasCollect: data.userHasCollect,
      shareImage: data.shareImage || '',
      checkedSpecPrice: data.info.retailPrice,
      groupon: data.groupon || [],
      canShare: data.share,
      sold: data.sold || 0,
      stockTotal: _productList.reduce(function(sum, p) {
        return sum + (Number(p.number) || 0);
      }, 0),
      //选择规格时，默认展示第一张图片
      tmpPicUrl: _tmpPicUrl
    });

    //如果是通过分享的团购参加团购，则团购项目应该与分享的一致并且不可更改
    if (that.data.isGroupon && that.data.groupon.length > 0) {
      let groupons = that.data.groupon;
      for (var i = groupons.length - 1; i >= 0; i--) {
        if (groupons[i].id != that.data.grouponLink.rulesId) {
          groupons.splice(i, 1);
        }
      }
      if (groupons.length > 0) {
        groupons[0].checked = true;
      }
      //重设团购规格
      that.setData({
        groupon: groupons
      });
    }

    that.setData({
      collect: data.userHasCollect == 1
    });

    if (data.info.detail) {
      WxParse.wxParse('goodsDetail', 'html', data.info.detail, that);
    }
    //获取推荐商品
    that.getGoodsRelated();
  },

  // 获取推荐商品
  getGoodsRelated: function() {
    let that = this;
    util.request(api.GoodsRelated, {
      id: that.data.id
    }).then(function(res) {
      if (res.errno === 0) {
        that.setData({
          relatedGoods: (res.data && res.data.list) || [],
        });
      }
    }).catch(function() {
      // 推荐商品失败不影响主流程
      console.warn('推荐商品加载失败');
    });
  },

  // 团购选择
  clickGroupon: function(event) {
    let that = this;

    //参与团购，不可更改选择
    if (that.data.isGroupon) {
      return;
    }

    let specName = event.currentTarget.dataset.name;
    let specValueId = event.currentTarget.dataset.valueId;

    let _grouponList = this.data.groupon;
    for (let i = 0; i < _grouponList.length; i++) {
      if (_grouponList[i].id == specValueId) {
        if (_grouponList[i].checked) {
          _grouponList[i].checked = false;
        } else {
          _grouponList[i].checked = true;
        }
      } else {
        _grouponList[i].checked = false;
      }
    }

    this.setData({
      groupon: _grouponList,
    });
  },

  // 规格选择
  clickSkuValue: function(event) {
    let that = this;
    let specName = event.currentTarget.dataset.name;
    let specValueId = event.currentTarget.dataset.valueId;

    //判断是否可以点击

    //TODO 性能优化，可在wx:for中添加index，可以直接获取点击的属性名和属性值，不用循环
    let _specificationList = this.data.specificationList;
    for (let i = 0; i < _specificationList.length; i++) {
      if (_specificationList[i].name === specName) {
        for (let j = 0; j < _specificationList[i].valueList.length; j++) {
          if (_specificationList[i].valueList[j].id == specValueId) {
            //如果已经选中，则反选
            if (_specificationList[i].valueList[j].checked) {
              _specificationList[i].valueList[j].checked = false;
            } else {
              _specificationList[i].valueList[j].checked = true;
            }
          } else {
            _specificationList[i].valueList[j].checked = false;
          }
        }
      }
    }
    this.setData({
      specificationList: _specificationList,
    });
    //重新计算spec改变后的信息
    this.changeSpecInfo();

    //重新计算哪些值不可以点击
  },

  //获取选中的团购信息
  getCheckedGrouponValue: function() {
    let checkedValues = {};
    let _grouponList = this.data.groupon;
    for (let i = 0; i < _grouponList.length; i++) {
      if (_grouponList[i].checked) {
        checkedValues = _grouponList[i];
      }
    }

    return checkedValues;
  },

  //获取选中的规格信息
  getCheckedSpecValue: function() {
    let checkedValues = [];
    let _specificationList = this.data.specificationList;
    for (let i = 0; i < _specificationList.length; i++) {
      let _checkedObj = {
        name: _specificationList[i].name,
        valueId: 0,
        valueText: ''
      };
      for (let j = 0; j < _specificationList[i].valueList.length; j++) {
        if (_specificationList[i].valueList[j].checked) {
          _checkedObj.valueId = _specificationList[i].valueList[j].id;
          _checkedObj.valueText = _specificationList[i].valueList[j].value;
        }
      }
      checkedValues.push(_checkedObj);
    }

    return checkedValues;
  },

  //判断规格是否选择完整
  isCheckedAllSpec: function() {
    return !this.getCheckedSpecValue().some(function(v) {
      if (v.valueId == 0) {
        return true;
      }
    });
  },

  getCheckedSpecKey: function() {
    let checkedValue = this.getCheckedSpecValue().map(function(v) {
      return v.valueText;
    });
    return checkedValue;
  },

  // 规格改变时，重新计算价格及显示信息
  changeSpecInfo: function() {
    let checkedNameValue = this.getCheckedSpecValue();

    //设置选择的信息
    let checkedValue = checkedNameValue.filter(function(v) {
      if (v.valueId != 0) {
        return true;
      } else {
        return false;
      }
    }).map(function(v) {
      return v.valueText;
    });
    if (checkedValue.length > 0) {
      this.setData({
        tmpSpecText: checkedValue.join('　')
      });
    } else {
      this.setData({
        tmpSpecText: '请选择规格数量'
      });
    }

    if (this.isCheckedAllSpec()) {
      this.setData({
        checkedSpecText: this.data.tmpSpecText
      });

      // 规格所对应的货品选择以后
      let checkedProductArray = this.getCheckedProductItem(this.getCheckedSpecKey());
      if (!checkedProductArray || checkedProductArray.length <= 0) {
        this.setData({
          soldout: true,
          stock: 0
        });
        console.error('规格所对应货品不存在');
        return;
      }

      let checkedProduct = checkedProductArray[0];
      //console.log("checkedProduct: "+checkedProduct.url);
      let productNumber = Number(checkedProduct.number) || 0;
      if (productNumber > 0) {
        // 显示库存，并把购买数量限制在库存以内
        let _number = this.data.number;
        if (_number > productNumber) {
          _number = productNumber;
        }
        this.setData({
          checkedSpecPrice: checkedProduct.price,
          tmpPicUrl: checkedProduct.url,
          soldout: false,
          stock: productNumber,
          number: _number
        });
      } else {
        this.setData({
          checkedSpecPrice: this.data.goods.retailPrice,
          soldout: true,
          stock: 0
        });
      }

    } else {
      this.setData({
        checkedSpecText: '规格数量选择',
        checkedSpecPrice: this.data.goods.retailPrice,
        soldout: false,
        stock: -1
      });
    }

  },

  // 获取选中的产品（根据规格）
  getCheckedProductItem: function(key) {
    return (this.data.productList || []).filter(function(v) {
      if (v.specifications.toString() == key.toString()) {
        return true;
      } else {
        return false;
      }
    });
  },

  // 点击买家评价照片：全屏预览
  previewCommentImage: function(event) {
    var src = event.currentTarget.dataset.src;
    var urls = event.currentTarget.dataset.urls;
    if (!src) {
      return;
    }
    wx.previewImage({
      current: src,
      urls: (urls && urls.length) ? urls : [src]
    });
  },

  onLoad: function(options) {
    // 页面初始化 options为页面跳转所带来的参数
    if (options.grouponId) {
      // 从「正在拼团 / 好友分享」进入：先取团购信息，再按团购商品加载详情
      this.setData({
        isGroupon: true,
      });
      this.getGrouponInfo(options.grouponId);
    } else if (options.id) {
      this.setData({
        id: parseInt(options.id)
      });
      this.getGoodsInfo();
    }
    let that = this;
    wx.getSetting({
        success: function (res) {
            console.log(res)
            //不存在相册授权
            if (!res.authSetting['scope.writePhotosAlbum']) {
                wx.authorize({
                    scope: 'scope.writePhotosAlbum',
                    success: function () {
                        that.setData({
                            canWrite: true
                        })
                    },
                    fail: function (err) {
                        that.setData({
                            canWrite: false
                        })
                    }
                })
            } else {
                that.setData({
                    canWrite: true
                });
            }
        }
    })
  },
  onShow: function() {
    // 页面显示
    var that = this;
    util.request(api.CartGoodsCount).then(function(res) {
      if (res.errno === 0) {
        that.setData({
          cartGoodsCount: res.data
        });
      }
    }).catch(function() {
      // 角标失败不影响商品展示
    });
  },

  //添加或是取消收藏
  addCollectOrNot: function() {
    let that = this;
    util.request(api.CollectAddOrDelete, {
        type: 0,
        valueId: this.data.id
      }, "POST")
      .then(function(res) {
        if (that.data.userHasCollect == 1) {
          that.setData({
            collect: false,
            userHasCollect: 0
          });
        } else {
          that.setData({
            collect: true,
            userHasCollect: 1
          });
        }

      });

  },

  //立即购买（先自动加入购物车）
  addFast: function() {
    var that = this;
    if (this.data.openAttr == false) {
      //打开规格选择窗口
      this.setData({
        openAttr: !this.data.openAttr
      });
    } else {

      //提示选择完整规格
      if (!this.isCheckedAllSpec()) {
        util.showErrorToast('请选择完整规格');
        return false;
      }

      //根据选中的规格，判断是否有对应的sku信息
      let checkedProductArray = this.getCheckedProductItem(this.getCheckedSpecKey());
      if (!checkedProductArray || checkedProductArray.length <= 0) {
        //找不到对应的product信息，提示没有库存
        util.showErrorToast('没有库存');
        return false;
      }

      let checkedProduct = checkedProductArray[0];
      //验证库存
      if ((Number(checkedProduct.number) || 0) <= 0) {
        util.showErrorToast('没有库存');
        return false;
      }

      //验证团购是否有效
      let checkedGroupon = this.getCheckedGrouponValue();

      //立即购买
      util.request(api.CartFastAdd, {
          goodsId: this.data.goods.id,
          number: this.data.number,
          productId: checkedProduct.id
        }, "POST")
        .then(function(res) {
          if (res.errno == 0) {
            // 立即购买：cartId 指向本次货品；团购信息只在确实选了团购时写入，
            // 否则必须清掉上一次的残留，避免结算页拿旧 cartId / 旧团购规则算错金额
            try {
              wx.setStorageSync('cartId', res.data);
              if (checkedGroupon && checkedGroupon.id) {
                wx.setStorageSync('grouponRulesId', checkedGroupon.id);
              } else {
                wx.removeStorageSync('grouponRulesId');
              }
              if (that.data.grouponLink && that.data.grouponLink.id) {
                wx.setStorageSync('grouponLinkId', that.data.grouponLink.id);
              } else {
                wx.removeStorageSync('grouponLinkId');
              }
              // 新一次结算不使用上一次选过的优惠券，由后端自动匹配最合适的券
              wx.removeStorageSync('couponId');
              wx.removeStorageSync('userCouponId');
            } catch (e) {
              console.error('保存结算参数失败', e);
            }
            wx.navigateTo({
              url: '/pages/checkout/checkout'
            });
          } else {
            util.showErrorToast(res.errmsg || '购买失败，请稍后重试');
          }
        }).catch(function() {
          util.showErrorToast('网络异常，请稍后重试');
        });
    }


  },

  //添加到购物车
  addToCart: function() {
    var that = this;
    if (this.data.openAttr == false) {
      //打开规格选择窗口
      this.setData({
        openAttr: !this.data.openAttr
      });
    } else {

      //提示选择完整规格
      if (!this.isCheckedAllSpec()) {
        util.showErrorToast('请选择完整规格');
        return false;
      }

      //根据选中的规格，判断是否有对应的sku信息
      let checkedProductArray = this.getCheckedProductItem(this.getCheckedSpecKey());
      if (!checkedProductArray || checkedProductArray.length <= 0) {
        //找不到对应的product信息，提示没有库存
        util.showErrorToast('没有库存');
        return false;
      }

      let checkedProduct = checkedProductArray[0];
      //验证库存
      if ((Number(checkedProduct.number) || 0) <= 0) {
        util.showErrorToast('没有库存');
        return false;
      }

      //添加到购物车
      util.request(api.CartAdd, {
          goodsId: this.data.goods.id,
          number: this.data.number,
          productId: checkedProduct.id
        }, "POST")
        .then(function(res) {
          let _res = res;
          if (_res.errno == 0) {
            wx.showToast({
              title: '添加成功'
            });
            that.setData({
              openAttr: !that.data.openAttr,
              cartGoodsCount: _res.data
            });
            if (that.data.userHasCollect == 1) {
              that.setData({
                collect: true
              });
            } else {
              that.setData({
                collect: false
              });
            }
          } else {
            util.showErrorToast(_res.errmsg);
          }

        }).catch(function() {
          util.showErrorToast('网络异常，请稍后重试');
        });
    }

  },

  cutNumber: function() {
    this.setData({
      number: (this.data.number - 1 > 1) ? this.data.number - 1 : 1
    });
  },
  addNumber: function() {
    // 有库存时不能加超：选了规格就按该规格库存限制
    var stock = this.data.stock;
    if (stock >= 0 && this.data.number + 1 > stock) {
      util.showErrorToast('库存仅剩 ' + stock + ' 件');
      return;
    }
    this.setData({
      number: this.data.number + 1
    });
  },
  onHide: function() {
    // 页面隐藏

  },
  onUnload: function() {
    // 页面关闭

  },
  switchAttrPop: function() {
    if (this.data.openAttr == false) {
      this.setData({
        openAttr: !this.data.openAttr
      });
    }
  },
  closeAttr: function() {
    this.setData({
      openAttr: false,
    });
  },
  closeShare: function() {
    this.setData({
      openShare: false,
    });
  },
  openCartPage: function() {
    wx.switchTab({
      url: '/pages/cart/cart'
    });
  },
  onReady: function() {
    // 页面渲染完成

  }

})