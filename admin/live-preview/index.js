// admin/live-preview/index.js — public entry point for the Live Design
// Studio preview pane. The P1-A admin shell imports mountLivePreview from
// here (bundled with the rest of the admin SPA) and createDraftState to
// build the shared draft state. See README.md in this folder for the full
// mount contract and message protocol.

export { mountLivePreview, VIEWPORTS, PREVIEW_PAGES } from './preview-pane.js';
export { createDraftState, diffConfigs, cloneConfig } from './draft-state.js';
export { renderCompareTable, compareRows } from './compare.js';
export { PREVIEW_MESSAGE_TYPES, validatePreviewMessage, isAllowedPreviewPath } from '../../shared/preview-protocol.js';
export { CLICK_MAP, matchClickTarget, matchClickTargetElement } from '../../shared/click-map.js';
