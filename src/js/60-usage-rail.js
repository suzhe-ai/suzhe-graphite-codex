  (function initOfficialQuotaClean() {
    const removeLegacyRail = () => {
      document.querySelectorAll(".cd-rail, .cd-rail-btn").forEach((el) => el.remove());
      if (_rootEl.hasAttribute("data-cd-rail")) _rootEl.removeAttribute("data-cd-rail");
      if (_rootEl.hasAttribute("data-cd-rail-pad")) _rootEl.removeAttribute("data-cd-rail-pad");
    };

    _bus.railKick = removeLegacyRail;

    onClean(() => {
      removeLegacyRail();
    });

    try {
      removeLegacyRail();
    } catch {}
  })();
