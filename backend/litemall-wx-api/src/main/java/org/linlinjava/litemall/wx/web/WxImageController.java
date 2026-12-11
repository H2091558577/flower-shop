package org.linlinjava.litemall.wx.web;

import org.apache.commons.logging.Log;
import org.apache.commons.logging.LogFactory;
import org.linlinjava.litemall.db.domain.LitemallImage;
import org.linlinjava.litemall.db.service.LitemallImageService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;

/**
 * 图片访问接口：图片存在数据库里，这里把二进制内容返回给浏览器 / 小程序。
 * <p>
 * 地址形如 /wx/image/12（相对地址），所以换 IP、换端口、换目录都不影响图片显示。
 */
@RestController
@RequestMapping("/wx/image")
@Validated
public class WxImageController {
    private final Log logger = LogFactory.getLog(WxImageController.class);

    @Autowired
    private LitemallImageService imageService;

    @GetMapping("/{id}")
    public ResponseEntity<byte[]> fetch(@PathVariable Integer id, WebRequest request) {
        LitemallImage image = imageService.findById(id);
        if (image == null) {
            return ResponseEntity.notFound().build();
        }
        byte[] data = imageService.data(id);
        if (data == null || data.length == 0) {
            return ResponseEntity.notFound().build();
        }
        /* 图片可能被后台替换（同名覆盖），所以不能长缓存：
           用 ETag + no-cache，浏览器每次带 If-None-Match 来问一下，
           没变就返回 304（不重新下载），变了就立刻拿到新图。 */
        String etag = "\"" + image.getId() + "-" + image.getSize() + "\"";
        if (request.checkNotModified(etag)) {
            return ResponseEntity.status(HttpStatus.NOT_MODIFIED)
                    .eTag(etag)
                    .cacheControl(CacheControl.noCache())
                    .build();
        }
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(image.getContentType() == null ? "image/jpeg" : image.getContentType());
        } catch (Exception e) {
            mediaType = MediaType.IMAGE_JPEG;
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .eTag(etag)
                .cacheControl(CacheControl.noCache())
                .body(data);
    }

    /**
     * 图片信息（调试用）
     */
    @GetMapping("/info/{id}")
    public Object info(@PathVariable Integer id) {
        LitemallImage image = imageService.findById(id);
        if (image == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok().body(image);
    }
}
