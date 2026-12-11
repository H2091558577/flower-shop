package org.linlinjava.litemall.db.service;

import org.linlinjava.litemall.db.dao.LitemallImageMapper;
import org.linlinjava.litemall.db.domain.LitemallImage;
import org.springframework.stereotype.Service;

import javax.annotation.Resource;
import java.time.LocalDateTime;

/**
 * 图片（存数据库）服务。
 * <p>
 * 对外只暴露一个相对地址 <code>/wx/image/{id}</code>，图片内容从 litemall_image 表读。
 */
@Service
public class LitemallImageService {
    @Resource
    private LitemallImageMapper imageMapper;

    /** 图片访问地址前缀（相对地址，换 IP / 端口都不受影响） */
    public static final String URL_PREFIX = "/wx/image/";

    /**
     * 保存一张图片：同名图片会被覆盖（重复导入/重复上传不会产生垃圾数据）
     *
     * @param name        图片名（建议用文件名）
     * @param data        图片二进制
     * @param contentType MIME 类型，可为空
     * @return 保存后的记录
     */
    public LitemallImage save(String name, byte[] data, String contentType) {
        if (data == null || data.length == 0) {
            return null;
        }
        if (name == null || name.trim().isEmpty()) {
            name = "image_" + System.currentTimeMillis();
        }
        LocalDateTime now = LocalDateTime.now();
        LitemallImage image = new LitemallImage();
        image.setName(name);
        image.setContentType(guessContentType(name, contentType));
        image.setSize(data.length);
        image.setData(data);
        image.setUpdateTime(now);

        LitemallImage exist = imageMapper.findByName(name);
        if (exist != null) {
            image.setId(exist.getId());
            imageMapper.update(image);
            return findById(exist.getId());
        }
        image.setAddTime(now);
        imageMapper.insert(image);
        return findById(image.getId());
    }

    /**
     * 保存并返回可访问的相对地址（带 ?v=字节数，图片内容一变地址就变，浏览器不会拿旧缓存）
     * <p>
     * 注意：这是「上传」入口，每次都要生成独立图片，不能按文件名覆盖——
     * 不同鲜花上传同名照片（例如手机默认的 IMG_1024.jpg）时，
     * 按名字覆盖会把先前那款鲜花的图悄悄替换掉。
     * 幂等导入（import_images_to_db）请继续直接调用 {@link #save}。
     */
    public String saveAndGetUrl(String name, byte[] data, String contentType) {
        LitemallImage image = save(uniqueName(name), data, contentType);
        return image == null ? null : versionedUrl(image.getId(), image.getSize());
    }

    /** 给上传的文件名加时间戳 + 随机后缀，保证每次上传互不覆盖 */
    private String uniqueName(String name) {
        if (name == null || name.trim().isEmpty()) {
            return "upload_" + System.currentTimeMillis();
        }
        int dot = name.lastIndexOf('.');
        String base = dot > 0 ? name.substring(0, dot) : name;
        String ext = dot > 0 ? name.substring(dot) : "";
        return base + "_" + System.currentTimeMillis()
                + "_" + (int) (Math.random() * 10000) + ext;
    }

    /** 带版本号的图片地址：/wx/image/12?v=137001 */
    public String versionedUrl(Integer id, Integer size) {
        if (id == null) {
            return null;
        }
        return URL_PREFIX + id + "?v=" + (size == null ? 0 : size);
    }

    public LitemallImage findById(Integer id) {
        if (id == null) {
            return null;
        }
        return imageMapper.findById(id);
    }

    public byte[] data(Integer id) {
        if (id == null) {
            return null;
        }
        LitemallImage image = imageMapper.findByIdWithData(id);
        return image == null ? null : image.getData();
    }

    public String url(Integer id) {
        return id == null ? null : URL_PREFIX + id;
    }

    public int count() {
        return imageMapper.count();
    }

    /**
     * 从 /wx/image/12 这样的地址里取出图片ID，取不到返回 null
     */
    public Integer idFromUrl(String url) {
        if (url == null || !url.startsWith(URL_PREFIX)) {
            return null;
        }
        String idStr = url.substring(URL_PREFIX.length());
        int slash = idStr.indexOf('/');
        if (slash >= 0) {
            idStr = idStr.substring(0, slash);
        }
        int qmark = idStr.indexOf('?');
        if (qmark >= 0) {
            idStr = idStr.substring(0, qmark);
        }
        try {
            return Integer.valueOf(idStr);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private String guessContentType(String name, String contentType) {
        if (contentType != null && contentType.startsWith("image/")) {
            return contentType;
        }
        String lower = name == null ? "" : name.toLowerCase();
        if (lower.endsWith(".png")) {
            return "image/png";
        }
        if (lower.endsWith(".gif")) {
            return "image/gif";
        }
        if (lower.endsWith(".webp")) {
            return "image/webp";
        }
        return "image/jpeg";
    }
}
