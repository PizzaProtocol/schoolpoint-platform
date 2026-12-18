/**
 * Stacking layers for the floating TextFormattingToolbar and its dropdowns.
 *
 * Header reference (checked against the app):
 *  - global MainLayout AppBar (the "Content Studio" / lesson header strip):
 *    `theme.zIndex.appBar` = 1100 (fixed, explicit z-index);
 *  - ContentStudioLayout panel: no explicit z-index (normal flow);
 *  - lesson editor header AppBar: `position="static"` (no z-index);
 *  - MUI Drawer: 1200, Modal/Popover/Menu: 1300, Tooltip: 1500.
 *
 * The toolbar is portaled to document.body with a fixed Popper, so 1250 puts
 * it above both the app header (1100) and the drawer (1200), while staying
 * below modal dialogs (1300). Dropdowns/popovers spawned by the toolbar are
 * one step higher (1310) so they always paint above the toolbar itself.
 */
export const TEXT_TOOLBAR_Z_INDEX = 1250;
export const TEXT_TOOLBAR_MENU_Z_INDEX = 1310;
