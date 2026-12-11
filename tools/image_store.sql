-- ============================================================
--  图片表：图片本体直接存在数据库里
--
--  背景：项目原来只在数据库里存一个图片地址，图片文件放磁盘/外部图床。
--        地址一变（端口、IP、图床失效）图片就全打不开。
--        这里把图片二进制存进 litemall_image，数据库里只留 /wx/image/{id}
--        这样的内部地址，由后端从数据库读出图片返回。
--
--  用法（已有数据库执行一次即可，幂等）：
--    mysql -h127.0.0.1 -uroot -proot --default-character-set=utf8mb4 litemall < tools\image_store.sql
-- ============================================================

DROP TABLE IF EXISTS `litemall_image`;
CREATE TABLE `litemall_image` (
  `id` int(11) NOT NULL AUTO_INCREMENT COMMENT '图片ID',
  `name` varchar(120) NOT NULL DEFAULT '' COMMENT '图片名称（文件名），同名重复导入会覆盖',
  `content_type` varchar(60) NOT NULL DEFAULT 'image/jpeg' COMMENT 'MIME类型',
  `size` int(11) NOT NULL DEFAULT '0' COMMENT '字节数',
  `data` longblob NOT NULL COMMENT '图片二进制内容',
  `add_time` datetime DEFAULT NULL,
  `update_time` datetime DEFAULT NULL,
  `deleted` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='图片（图片本体存在数据库里）';
