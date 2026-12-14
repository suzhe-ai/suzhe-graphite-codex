## Summary

<!-- Briefly describe what changed and why. -->

## Verification Checklist

- [ ] Edited modular sources in `src/` only (did not hand-edit `theme/custom.css` or `theme/custom.js`)
- [ ] Rebuilt artifacts with `npm run build`
- [ ] `npm run check` passes (`build:check` + `lint` + `node:test`)
- [ ] Zero `:has()`, zero active `backdrop-filter: blur()`, zero `.5px` `font-size`, zero `font-weight: 450`, zero frontend comments
- [ ] `<= 1` `MutationObserver` and `<= 1` `setInterval`; all listeners/attributes cleaned up in `onClean(...)`
- [ ] Updated all 5 locales (`en`, `zh-CN`, `zh-TW`, `ja`, `ko`) with matching placeholders if UI copy changed
- [ ] Verified in both Dark Graphite and Warm Paper Light modes (including expanded composer, right split-pane, and Settings)
- [ ] Ran `npm run bench` (including after opening Settings/Plugins) and confirmed all DOM insertion zones stay `< 8ms`
