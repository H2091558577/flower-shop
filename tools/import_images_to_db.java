/* ============================================================
   把文件里的图片"照片本体"写进 MySQL，并把业务表里的图片地址改成
   /wx/image/{id}（由后端从数据库读出图片返回）

   为什么这么做：
     以前数据库里只存图片地址（url），图片文件放在磁盘/外部图床。
     地址一变（端口、IP、图床失效）图片就全部打不开 ——
     后台上传的图片被写成 http://localhost:8080/... 就是这么失效的。
     现在图片二进制存在 litemall_image.data 里，业务表里只留一个
     内部地址 /wx/image/{id}，换端口/换IP/换目录都不影响显示。

   用法（需要 JDK 11+，先建表：tools\image_store.sql）：
     java -cp <mysql-connector-java.jar> tools/import_images_to_db.java
     可选参数：图片目录、mysql地址、账号、密码（有默认值）

   幂等：同名图片会覆盖，重复执行不会产生重复数据。
   ============================================================ */
import java.io.File;
import java.nio.file.Files;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class ImportImagesToDb {

    private static final String IMAGE_URL = "/wx/image/";

    /** 图片ID -> 字节数（用于拼 ?v= 版本号） */
    private static final Map<Integer, Integer> IMAGE_SIZES = new HashMap<>();
    /** 图片名 -> 字节数 */
    private static final Map<String, Integer> IMAGE_BYTES = new HashMap<>();

    /** 图片地址：带 ?v=字节数，图片内容一变地址就变，浏览器不会拿旧缓存 */
    private static String imgUrl(Integer id) {
        if (id == null) {
            return null;
        }
        Integer size = IMAGE_SIZES.get(id);
        return IMAGE_URL + id + "?v=" + (size == null ? 0 : size);
    }

    public static void main(String[] args) throws Exception {
        String dir = args.length > 0 ? args[0]
                : "backend/litemall-all/src/main/resources/static/flower";
        String host = args.length > 1 ? args[1] : "127.0.0.1";
        String user = args.length > 2 ? args[2] : "root";
        String pass = args.length > 3 ? args[3] : "root";

        File folder = new File(dir);
        if (!folder.isDirectory()) {
            System.out.println("找不到图片目录：" + folder.getAbsolutePath());
            System.exit(1);
        }

        File[] files = folder.listFiles((d, name) ->
                name.matches("goods_\\d{3}(_[bc])?\\.jpg") ||
                name.matches("banner_\\d+\\.jpg") ||
                name.matches("brand_\\d+\\.jpg") ||
                name.matches("topic_\\d+\\.jpg") ||
                name.matches("icon_\\d+\\.png") ||
                name.equals("logo.png"));
        if (files == null || files.length == 0) {
            System.out.println("图片目录里没有可导入的图片：" + folder.getAbsolutePath());
            System.exit(1);
        }
        Arrays.sort(files, Comparator.comparing(File::getName));

        String url = "jdbc:mysql://" + host + ":3306/litemall?useUnicode=true&characterEncoding=UTF-8"
                + "&serverTimezone=Asia/Shanghai&useSSL=false&allowPublicKeyRetrieval=true";
        Class.forName("com.mysql.cj.jdbc.Driver");

        try (Connection conn = DriverManager.getConnection(url, user, pass)) {
            conn.setAutoCommit(false);

            /* ---------- 1. 图片写进 litemall_image ---------- */
            Map<String, Integer> imageIds = new LinkedHashMap<>();
            String upsert = "INSERT INTO litemall_image (name, content_type, size, data, add_time, update_time, deleted) "
                    + "VALUES (?, ?, ?, ?, NOW(), NOW(), 0) "
                    + "ON DUPLICATE KEY UPDATE content_type = VALUES(content_type), size = VALUES(size), "
                    + "data = VALUES(data), update_time = NOW()";
            long total = 0;
            for (File f : files) {
                byte[] bytes = Files.readAllBytes(f.toPath());
                total += bytes.length;
                String type = f.getName().endsWith(".png") ? "image/png" : "image/jpeg";
                IMAGE_BYTES.put(f.getName(), bytes.length);
                try (PreparedStatement ps = conn.prepareStatement(upsert)) {
                    ps.setString(1, f.getName());
                    ps.setString(2, type);
                    ps.setInt(3, bytes.length);
                    ps.setBytes(4, bytes);
                    ps.executeUpdate();
                }
            }
            try (Statement st = conn.createStatement();
                 ResultSet rs = st.executeQuery("SELECT id, name FROM litemall_image WHERE deleted = 0")) {
                while (rs.next()) {
                    imageIds.put(rs.getString("name"), rs.getInt("id"));
                }
            }
            for (Map.Entry<String, Integer> e : imageIds.entrySet()) {
                IMAGE_SIZES.put(e.getValue(), IMAGE_BYTES.getOrDefault(e.getKey(), 0));
            }
            System.out.println("图片进库：" + files.length + " 张，" + (total / 1024) + " KB，litemall_image 现有 " + imageIds.size() + " 条");

            /* ---------- 2. 鲜花：主图 + 图集 + 规格货品 ---------- */
            Map<Integer, Integer> goodsMain = new HashMap<>();
            int goodsUpdated = 0;
            for (Map.Entry<String, Integer> e : imageIds.entrySet()) {
                Matcher m = Pattern.compile("^goods_(\\d{3})\\.jpg$").matcher(e.getKey());
                if (m.matches()) {
                    goodsMain.put(Integer.valueOf(m.group(1)), e.getValue());
                }
            }
            String updateGoods = "UPDATE litemall_goods SET pic_url = ?, gallery = ? WHERE id = ?";
            for (Map.Entry<Integer, Integer> e : goodsMain.entrySet()) {
                int goodsId = e.getKey();
                Integer mainId = e.getValue();
                Integer bId = imageIds.get(String.format("goods_%03d_b.jpg", goodsId));
                Integer cId = imageIds.get(String.format("goods_%03d_c.jpg", goodsId));
                List<String> gallery = new ArrayList<>();
                gallery.add(imgUrl(mainId));
                if (bId != null) {
                    gallery.add(imgUrl(bId));
                }
                if (cId != null) {
                    gallery.add(imgUrl(cId));
                }
                String galleryJson = "[\"" + String.join("\",\"", gallery) + "\"]";
                try (PreparedStatement ps = conn.prepareStatement(updateGoods)) {
                    ps.setString(1, imgUrl(mainId));
                    ps.setString(2, galleryJson);
                    ps.setInt(3, goodsId);
                    goodsUpdated += ps.executeUpdate();
                }
            }

            /* 货品：同一个鲜花按货品ID顺序分到 主图 / _b / _c */
            String selectProducts = "SELECT goods_id, id FROM litemall_goods_product WHERE deleted = 0 ORDER BY goods_id, id";
            List<int[]> products = new ArrayList<>();
            try (Statement st = conn.createStatement(); ResultSet rs = st.executeQuery(selectProducts)) {
                while (rs.next()) {
                    products.add(new int[]{rs.getInt(1), rs.getInt(2)});
                }
            }
            Map<Integer, Integer> productSeq = new HashMap<>();
            int productUpdated = 0;
            for (int[] p : products) {
                int goodsId = p[0];
                int productId = p[1];
                int seq = productSeq.merge(goodsId, 1, Integer::sum) - 1;
                Integer imgId = imageIds.get(String.format("goods_%03d%s.jpg", goodsId, seq == 1 ? "_b" : seq == 2 ? "_c" : ""));
                if (imgId == null) {
                    continue;
                }
                try (PreparedStatement ps = conn.prepareStatement("UPDATE litemall_goods_product SET url = ? WHERE id = ?")) {
                    ps.setString(1, imgUrl(imgId));
                    ps.setInt(2, productId);
                    productUpdated += ps.executeUpdate();
                }
            }

            /* ---------- 3. 轮播 / 品牌 / 专题 ---------- */
            int adUpdated = updateByIndex(conn, imageIds, "banner_", "UPDATE litemall_ad SET url = ? WHERE id = ?");
            int brandUpdated = updateByIndex(conn, imageIds, "brand_", "UPDATE litemall_brand SET pic_url = ? WHERE id = ?");
            int topicUpdated = updateByIndex(conn, imageIds, "topic_", "UPDATE litemall_topic SET pic_url = ? WHERE id = ?");

            /* ---------- 4. 类目图标 / 二级类目图 ---------- */
            int catUpdated = 0;
            Map<Integer, Integer> iconIds = new HashMap<>();
            for (Map.Entry<String, Integer> e : imageIds.entrySet()) {
                Matcher m = Pattern.compile("^icon_(\\d+)\\.png$").matcher(e.getKey());
                if (m.matches()) {
                    iconIds.put(Integer.valueOf(m.group(1)), e.getValue());
                }
            }
            for (Map.Entry<Integer, Integer> e : iconIds.entrySet()) {
                try (PreparedStatement ps = conn.prepareStatement("UPDATE litemall_category SET icon_url = ? WHERE id = ?")) {
                    ps.setString(1, imgUrl(e.getValue()));
                    ps.setInt(2, e.getKey());
                    catUpdated += ps.executeUpdate();
                }
            }
            /* 二级类目的展示图原来指向 /flower/goods_XXX.jpg，这里换成对应鲜花的主图 */
            String selectCat = "SELECT id, pic_url FROM litemall_category WHERE deleted = 0 AND pid <> 0 AND pic_url IS NOT NULL AND pic_url <> ''";
            List<String[]> cats = new ArrayList<>();
            try (Statement st = conn.createStatement(); ResultSet rs = st.executeQuery(selectCat)) {
                while (rs.next()) {
                    cats.add(new String[]{rs.getString(1), rs.getString(2)});
                }
            }
            for (String[] c : cats) {
                Matcher m = Pattern.compile("goods_(\\d{3})").matcher(c[1]);
                if (!m.find()) {
                    continue;
                }
                Integer imgId = imageIds.get("goods_" + m.group(1) + ".jpg");
                if (imgId == null) {
                    continue;
                }
                try (PreparedStatement ps = conn.prepareStatement("UPDATE litemall_category SET pic_url = ? WHERE id = ?")) {
                    ps.setString(1, imgUrl(imgId));
                    ps.setInt(2, Integer.parseInt(c[0]));
                    catUpdated += ps.executeUpdate();
                }
            }

            /* ---------- 5. 规格图片（标准版 / 豪华版 / 尊享版） ----------
               注意：这里用 Unicode 转义而不是中文字面量。
               因为本文件可能被按 ANSI 编码编译（Windows 下 java 单文件模式默认用系统编码），
               中文字面量会变成乱码，导致 "WHERE value = ?" 匹配不到任何行。
               标准版 = \u6807\u51c6\u7248，豪华版 = \u8C6A\u534E\u7248，尊享版 = \u5C0A\u4EAB\u7248 */
            int specUpdated = 0;
            String[] specValues = {"\u6807\u51c6\u7248", "\u8C6A\u534E\u7248", "\u5C0A\u4EAB\u7248"};
            String[] specSuffix = {"", "_b", "_c"};
            for (Map.Entry<Integer, Integer> e : goodsMain.entrySet()) {
                int goodsId = e.getKey();
                for (int i = 0; i < specValues.length; i++) {
                    Integer imgId = imageIds.get(String.format("goods_%03d%s.jpg", goodsId, specSuffix[i]));
                    if (imgId == null) {
                        continue;
                    }
                    try (PreparedStatement ps = conn.prepareStatement(
                            "UPDATE litemall_goods_specification SET pic_url = ? WHERE goods_id = ? AND `value` = ?")) {
                        ps.setString(1, imgUrl(imgId));
                        ps.setInt(2, goodsId);
                        ps.setString(3, specValues[i]);
                        specUpdated += ps.executeUpdate();
                    }
                }
            }

            /* ---------- 6. 一级类目的展示图（用类目图标那张爬到的图） ---------- */
            int catPicUpdated = 0;
            try (PreparedStatement ps = conn.prepareStatement(
                    "UPDATE litemall_category SET pic_url = icon_url WHERE pid = 0 AND icon_url LIKE '/wx/image/%'")) {
                catPicUpdated += ps.executeUpdate();
            }

            /* ---------- 7. 评论晒图：外链失效的换成对应鲜花照片 ---------- */
            int commentUpdated = 0;
            String selectComments = "SELECT id, value_id, pic_urls FROM litemall_comment "
                    + "WHERE type = 0 AND pic_urls IS NOT NULL AND pic_urls <> '[]' AND pic_urls NOT LIKE '%/wx/image/%'";
            List<String[]> comments = new ArrayList<>();
            try (Statement st = conn.createStatement(); ResultSet rs = st.executeQuery(selectComments)) {
                while (rs.next()) {
                    comments.add(new String[]{rs.getString(1), rs.getString(2), rs.getString(3)});
                }
            }
            for (String[] c : comments) {
                Integer imgId = goodsMain.get(Integer.valueOf(c[1]));
                String newPics = imgId == null ? "[]" : "[\"" + imgUrl(imgId) + "\"]";
                try (PreparedStatement ps = conn.prepareStatement("UPDATE litemall_comment SET pic_urls = ? WHERE id = ?")) {
                    ps.setString(1, newPics);
                    ps.setInt(2, Integer.parseInt(c[0]));
                    commentUpdated += ps.executeUpdate();
                }
            }

            /* ---------- 8. 购物车 / 订单商品里的图片地址同步 ---------- */
            try (Statement st = conn.createStatement()) {
                st.executeUpdate("UPDATE litemall_cart c JOIN litemall_goods g ON c.goods_id = g.id SET c.pic_url = g.pic_url");
                st.executeUpdate("UPDATE litemall_order_goods og JOIN litemall_goods g ON og.goods_id = g.id SET og.pic_url = g.pic_url");
            }

            conn.commit();
            System.out.println("鲜花主图/图集：" + goodsUpdated + " 条；规格货品：" + productUpdated + " 条；规格图片：" + specUpdated + " 条");
            System.out.println("轮播：" + adUpdated + " 条；品牌：" + brandUpdated + " 条；专题：" + topicUpdated + " 条；类目：" + catUpdated + " 条（一级展示图 " + catPicUpdated + " 条）");
            System.out.println("评论晒图：" + commentUpdated + " 条");
            System.out.println("完成：图片已经存进数据库，业务表里的图片地址都是 " + IMAGE_URL + "{id}");
        }
    }

    /** banner_N / brand_N / topic_N -> 对应表的第 N 条记录 */
    private static int updateByIndex(Connection conn, Map<String, Integer> imageIds, String prefix, String sql) throws Exception {
        int updated = 0;
        for (Map.Entry<String, Integer> e : imageIds.entrySet()) {
            Matcher m = Pattern.compile("^" + prefix + "(\\d+)\\.jpg$").matcher(e.getKey());
            if (!m.matches()) {
                continue;
            }
            try (PreparedStatement ps = conn.prepareStatement(sql)) {
                ps.setString(1, imgUrl(e.getValue()));
                ps.setInt(2, Integer.parseInt(m.group(1)));
                updated += ps.executeUpdate();
            }
        }
        return updated;
    }
}
