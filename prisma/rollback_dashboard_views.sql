-- Marcha atrás de prisma/add_dashboard_views.sql. Borra las vistas guardadas; el diseño antiguo (DashboardPreference.widgets/tabs) no se tocó nunca.
ALTER TABLE `DashboardPreference` DROP COLUMN `activeViewId`;
DROP TABLE `DashboardView`;
