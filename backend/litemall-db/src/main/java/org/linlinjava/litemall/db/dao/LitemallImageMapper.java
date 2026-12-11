package org.linlinjava.litemall.db.dao;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Result;
import org.apache.ibatis.annotations.Results;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;
import org.apache.ibatis.type.ByteArrayTypeHandler;
import org.linlinjava.litemall.db.domain.LitemallImage;

/**
 * 图片表（图片本体存在数据库里）的简单 Mapper。
 * 这张表是后来加的，没有走 MyBatis 代码生成，所以直接用注解写 SQL。
 * <p>
 * 注意：LONGBLOB 字段一定要显式指定 ByteArrayTypeHandler，
 * 否则 MyBatis 会按未知类型处理、用 getObject 读取，读大图时会直接报错。
 */
public interface LitemallImageMapper {

    @Insert("INSERT INTO litemall_image (name, content_type, size, data, add_time, update_time, deleted) "
            + "VALUES (#{image.name}, #{image.contentType}, #{image.size}, #{image.data}, "
            + "#{image.addTime}, #{image.updateTime}, 0)")
    @Options(useGeneratedKeys = true, keyProperty = "image.id")
    int insert(@Param("image") LitemallImage image);

    @Update("UPDATE litemall_image SET name = #{image.name}, content_type = #{image.contentType}, "
            + "size = #{image.size}, data = #{image.data}, update_time = #{image.updateTime} "
            + "WHERE id = #{image.id}")
    int update(@Param("image") LitemallImage image);

    @Select("SELECT id, name, content_type AS contentType, size, add_time AS addTime, "
            + "update_time AS updateTime FROM litemall_image WHERE id = #{id} AND deleted = 0")
    LitemallImage findById(@Param("id") Integer id);

    /** 连图片内容一起查（读取图片二进制用） */
    @Select("SELECT id, name, content_type AS contentType, size, data, add_time AS addTime, "
            + "update_time AS updateTime FROM litemall_image WHERE id = #{id} AND deleted = 0")
    @Results(value = {
            @Result(column = "id", property = "id"),
            @Result(column = "name", property = "name"),
            @Result(column = "contentType", property = "contentType"),
            @Result(column = "size", property = "size"),
            @Result(column = "data", property = "data", typeHandler = ByteArrayTypeHandler.class),
            @Result(column = "addTime", property = "addTime"),
            @Result(column = "updateTime", property = "updateTime")
    })
    LitemallImage findByIdWithData(@Param("id") Integer id);

    @Select("SELECT id, name, content_type AS contentType, size, add_time AS addTime, "
            + "update_time AS updateTime FROM litemall_image WHERE name = #{name} AND deleted = 0 LIMIT 1")
    LitemallImage findByName(@Param("name") String name);

    @Select("SELECT COUNT(*) FROM litemall_image WHERE deleted = 0")
    int count();
}
