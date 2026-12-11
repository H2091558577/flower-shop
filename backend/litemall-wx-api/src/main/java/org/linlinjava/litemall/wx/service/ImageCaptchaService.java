package org.linlinjava.litemall.wx.service;

import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.Random;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 图片验证码服务
 * <p>
 * 使用 Java AWT 生成随机 4 位数字 + 字母的图片验证码，
 * 并以 key -> code 的形式缓存在内存中（5 分钟过期）。
 * 用于密码重置等场景，替代短信验证码。
 */
@Service
public class ImageCaptchaService {

    /**
     * 验证码缓存：key -> CaptchaItem
     */
    private static final ConcurrentHashMap<String, CaptchaHolder> captchaCache = new ConcurrentHashMap<>();

    /**
     * 验证码有效期（分钟）
     */
    private static final int EXPIRE_MINUTES = 5;

    /**
     * 验证码字符池：去掉容易混淆的 0/O、1/I/l
     */
    private static final char[] CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz".toCharArray();

    private static final Random RANDOM = new Random();

    /**
     * 内部持有类：记录验证码和过期时间
     */
    private static class CaptchaHolder {
        String code;
        LocalDateTime expireTime;

        CaptchaHolder(String code) {
            this.code = code;
            this.expireTime = LocalDateTime.now().plusMinutes(EXPIRE_MINUTES);
        }

        boolean isExpired() {
            return expireTime.isBefore(LocalDateTime.now());
        }
    }

    /**
     * 生成一张新的图片验证码并缓存
     *
     * @param key 前端生成的唯一 key（如 captcha_1699999999999）
     * @return base64 编码后的 PNG 图片字符串（不含 data:image/png;base64, 前缀）
     */
    public String generateCaptchaImage(String key) {
        // 清理过期缓存，避免内存泄漏
        cleanExpiredCache();

        String code = randomCode(4);
        captchaCache.put(key, new CaptchaHolder(code));

        BufferedImage image = drawImage(code);
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            ImageIO.write(image, "png", out);
            return Base64.getEncoder().encodeToString(out.toByteArray());
        } catch (Exception e) {
            throw new RuntimeException("生成图片验证码失败", e);
        }
    }

    /**
     * 校验图片验证码是否正确（一次性使用，校验后立即删除）
     *
     * @param key  验证码 key
     * @param code 用户输入的验证码
     * @return 是否匹配
     */
    public boolean validateCaptcha(String key, String code) {
        if (key == null || code == null) {
            return false;
        }
        CaptchaHolder holder = captchaCache.remove(key);
        if (holder == null || holder.isExpired()) {
            return false;
        }
        // 不区分大小写
        return holder.code.equalsIgnoreCase(code.trim());
    }

    /**
     * 随机生成指定长度的验证码
     */
    private String randomCode(int length) {
        StringBuilder sb = new StringBuilder(length);
        for (int i = 0; i < length; i++) {
            sb.append(CHARS[RANDOM.nextInt(CHARS.length)]);
        }
        return sb.toString();
    }

    /**
     * 绘制验证码图片
     */
    private BufferedImage drawImage(String code) {
        int width = 120;
        int height = 40;

        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = image.createGraphics();

        // 背景色
        g.setColor(new Color(240, 240, 240));
        g.fillRect(0, 0, width, height);

        // 干扰线
        g.setColor(new Color(180, 180, 180));
        for (int i = 0; i < 6; i++) {
            int x1 = RANDOM.nextInt(width);
            int y1 = RANDOM.nextInt(height);
            int x2 = RANDOM.nextInt(width);
            int y2 = RANDOM.nextInt(height);
            g.drawLine(x1, y1, x2, y2);
        }

        // 噪点
        for (int i = 0; i < 30; i++) {
            int x = RANDOM.nextInt(width);
            int y = RANDOM.nextInt(height);
            g.setColor(new Color(RANDOM.nextInt(150), RANDOM.nextInt(150), RANDOM.nextInt(150)));
            g.fillOval(x, y, 2, 2);
        }

        // 绘制字符，每个字符带轻微旋转
        Font font = new Font("Arial", Font.BOLD, 28);
        g.setFont(font);
        int charWidth = width / (code.length() + 1);
        for (int i = 0; i < code.length(); i++) {
            g.setColor(new Color(
                    RANDOM.nextInt(100),
                    RANDOM.nextInt(100) + 50,
                    RANDOM.nextInt(100)
            ));
            double angle = (RANDOM.nextDouble() - 0.5) * 0.4;
            int x = charWidth * (i + 1) - charWidth / 2 - 8;
            int y = height / 2 + 10;
            g.rotate(angle, x, y);
            g.drawString(String.valueOf(code.charAt(i)), x, y);
            g.rotate(-angle, x, y);
        }

        g.dispose();
        return image;
    }

    /**
     * 清理过期的验证码缓存
     */
    private void cleanExpiredCache() {
        captchaCache.entrySet().removeIf(entry -> entry.getValue().isExpired());
    }
}
