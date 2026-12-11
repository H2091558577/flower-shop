SELECT 'order51' AS k, id, order_sn, deleted FROM litemall_order WHERE id=51;
SELECT 'groupon' AS k, g.id, g.order_id, g.deleted AS g_del, o.deleted AS o_del FROM litemall_groupon g LEFT JOIN litemall_order o ON o.id=g.order_id;
SELECT 'og51' AS k, COUNT(*) AS c FROM litemall_order_goods WHERE order_id=51;
