-- SchoolPoint — V198: Remove duplicate ADMIN_MEDIA_ASSETS navigation item
-- The MEDIA_MANAGEMENT screen/menu (V197) replaces the old ADMIN_MEDIA_ASSETS
-- navigation entry for the media library root (/system/media). The old item
-- points directly to /system/media/assets and duplicates MEDIA_MANAGEMENT.
-- The screen ADMIN_MEDIA_ASSETS and frontend route remain intact.

DELETE FROM navigation_items
WHERE code = 'ADMIN_MEDIA_ASSETS'
  AND workspace = 'SYSTEM';
