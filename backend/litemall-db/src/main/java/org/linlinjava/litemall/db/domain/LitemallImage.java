package org.linlinjava.litemall.db.domain;

import java.time.LocalDateTime;

/**
 * 图片本体（存在数据库里）
 * <p>
 * 项目原来的做法是：数据库里只存一个图片地址（url），图片文件放在磁盘或外部图床。
 * 这样一旦路径、端口、图床地址变了，图片就全部打不开（本机就出现过：
 * 后台上传的图片地址被写成 http://localhost:8080/...，而服务实际跑在 8081）。
 * <p>
 * 现在把图片内容直接存进 litemall_image 表（LONGBLOB），
 * 数据库里只保留一个内部地址 /wx/image/{id}，由后端从数据库读出图片返回，
 * 于是：
 * 1. 图片不依赖磁盘目录、端口、域名，换 IP / 换端口都不会失效；
 * 2. 后台上传的照片和演示图片走同一套逻辑，不会再出现"本地放了图片还是打不开"。
 */
public class LitemallImage {
    private Integer id;
    /** 图片名称（文件名），用于重复导入时覆盖同一张图 */
    private String name;
    /** MIME 类型，如 image/jpeg、image/png */
    private String contentType;
    private Integer size;
    /** 图片二进制内容 */
    private byte[] data;
    private LocalDateTime addTime;
    private LocalDateTime updateTime;
    private Boolean deleted;

    public Integer getId() {
        return id;
    }

    public void setId(Integer id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getContentType() {
        return contentType;
    }

    public void setContentType(String contentType) {
        this.contentType = contentType;
    }

    public Integer getSize() {
        return size;
    }

    public void setSize(Integer size) {
        this.size = size;
    }

    public byte[] getData() {
        return data;
    }

    public void setData(byte[] data) {
        this.data = data;
    }

    public LocalDateTime getAddTime() {
        return addTime;
    }

    public void setAddTime(LocalDateTime addTime) {
        this.addTime = addTime;
    }

    public LocalDateTime getUpdateTime() {
        return updateTime;
    }

    public void setUpdateTime(LocalDateTime updateTime) {
        this.updateTime = updateTime;
    }

    public Boolean getDeleted() {
        return deleted;
    }

    public void setDeleted(Boolean deleted) {
        this.deleted = deleted;
    }
}
