(function(window, document){

  // --- Configuración por defecto ---
  const consentConfig = {
    text: "We would like to use optional cookies for preferences, statistics and marketing. They stay off unless you allow them, and you can change your choice at any time from the cookie icon.",
    image: "./img/cookie_100.png",
    colors: {
      // Banner
      bannerBg: "#f8f9fa",
      bannerText: "#000000",
      
      // Botones principales (los 3 del banner)
      buttonPrimaryBg: "#28a745",
      buttonPrimaryText: "#ffffff",
      buttonSecondaryBg: "#f2f2f2",
      buttonSecondaryText: "#000000",
      
      // Hover (efectos al pasar el mouse)
      buttonHoverBg: "#218838",
      buttonHoverText: "#ffffff",
      buttonSecondaryHoverBg: "#e0e0e0",
      buttonSecondaryHoverText: "#000000",
      
      // Botones de selección individuales (4 switches)
      switchOnBg: "#28a745",
      switchOffBg: "#cccccc",
      
      // Icono minimizado
      iconBg: "#28a745",
      
      // Botón de cierre (X)
      closeBtnBg: "#f2f2f2",
      closeBtnColor: "#000000",
      closeBtnHoverBg: "#e0e0e0",
      closeBtnHoverColor: "#000000"
    },
    
    // Tamaños de fuente personalizables
    fontSizes: {
      bannerText: "16px",
      optionText: "15px",
      buttonText: "14px"
    },
    
    // Posición e ícono
    iconPosition: "left",
    showMinimizedIcon: true,
    
    // Textos personalizables de categorías
    labels: {
      necessary: "Necessary",
      preferences: "Preferences",
      statistics: "Statistics",
      marketing: "Marketing"
    },
    
    // Textos personalizables de botones
    buttonTexts: {
      denyAll: "Deny All",
      allowSelection: "Allow Selection",
      allowAll: "Allow All"
    }
  };

  // merge shallow: window.ConsentBannerConfig may override keys
  const defaultConfig = window.ConsentBannerConfig || {};
  const config = Object.assign({}, consentConfig, defaultConfig);
  // merge nested objects (colors, fontSizes, labels, buttonTexts)
  config.colors = Object.assign({}, consentConfig.colors, (defaultConfig.colors || {}));
  config.fontSizes = Object.assign({}, consentConfig.fontSizes, (defaultConfig.fontSizes || {}));
  config.labels = Object.assign({}, consentConfig.labels, (defaultConfig.labels || {}));
  config.buttonTexts = Object.assign({}, consentConfig.buttonTexts, (defaultConfig.buttonTexts || {}));

  const style = document.createElement("link");
  style.rel = "stylesheet";
  style.href = "./dist/consent-banner.css";
  document.head.appendChild(style);

  const bannerHtml = `
    <div id="consentOverlay" class="hidden"></div>
    <div id="consentBanner" class="hidden">
      <button id="closeBtn">×</button>
      <p id="consentText">${config.text}</p>

      <div class="consentOption">
        <span>${config.labels.necessary}</span>
        <label class="switch">
          <input type="checkbox" id="necessaryCheckbox" checked disabled>
          <span class="slider round"></span>
        </label>
      </div>

      <div class="consentOption">
        <span>${config.labels.preferences}</span>
        <label class="switch">
          <input type="checkbox" id="preferencesCheckbox">
          <span class="slider round"></span>
        </label>
      </div>

      <div class="consentOption">
        <span>${config.labels.statistics}</span>
        <label class="switch">
          <input type="checkbox" id="statisticsCheckbox">
          <span class="slider round"></span>
        </label>
      </div>

      <div class="consentOption">
        <span>${config.labels.marketing}</span>
        <label class="switch">
          <input type="checkbox" id="marketingCheckbox">
          <span class="slider round"></span>
        </label>
      </div>

      <div id="bannerActions">
        <button id="denyAllBtn">${config.buttonTexts.denyAll}</button>
        <button id="allowSelectionBtn">${config.buttonTexts.allowSelection}</button>
        <button id="allowAllBtn">${config.buttonTexts.allowAll}</button>
      </div>
    </div>

    <div id="minimizedIcon">
      <img alt="Consent Icon">
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', bannerHtml);

  const consentBanner = document.getElementById("consentBanner");
  const consentOverlay = document.getElementById("consentOverlay");
  const minimizedIcon = document.getElementById("minimizedIcon");

  const closeBtn = document.getElementById("closeBtn");
  const denyAllBtn = document.getElementById("denyAllBtn");
  const allowSelectionBtn = document.getElementById("allowSelectionBtn");
  const allowAllBtn = document.getElementById("allowAllBtn");

  const preferencesCheckbox = document.getElementById("preferencesCheckbox");
  const statisticsCheckbox = document.getElementById("statisticsCheckbox");
  const marketingCheckbox = document.getElementById("marketingCheckbox");

  // --- Consentimiento: guardado, bloqueo de scripts y API ---
  // Los scripts opcionales quedan inertes hasta que el visitante acepta su categoría:
  //   <script type="text/plain" data-consent-category="marketing" src="..."></script>
  //   <template data-consent-category="statistics"> ...snippet completo... </template>
  const STORAGE_KEY = "userPreferences";
  const CONSENT_VERSION = 2;
  const CATEGORIES = ["preferences", "statistics", "marketing"];
  const MAX_AGE_DAYS = Number(config.consentMaxAgeDays) > 0 ? Number(config.consentMaxAgeDays) : 365;
  const KNOWN_COOKIES = {
    statistics: [/^_ga($|_)/, /^_gid$/, /^_gat/, /^_hj/],
    marketing: [/^_fbp$/, /^_fbc$/, /^_gcl_/]
  };

  let currentConsent = null; // null = el visitante todavía no decide
  const consentListeners = [];

  function readStoredConsent() {
    let raw = null;
    try { raw = window.localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
    if (!raw) return null;
    let prefs;
    try { prefs = JSON.parse(raw); } catch (e) { return null; }
    if (!prefs || typeof prefs !== "object") return null;
    // Formato anterior ({preferences, statistics, marketing} sin versión): esa elección se hizo con un botón,
    // así que se conserva y se guarda con la fecha de hoy (desde aquí cuentan los 12 meses).
    const legacy = prefs.version === undefined &&
      ("preferences" in prefs || "statistics" in prefs || "marketing" in prefs);
    if (!legacy) {
      if (prefs.version !== CONSENT_VERSION || typeof prefs.timestamp !== "number") return null;
      if (Date.now() - prefs.timestamp > MAX_AGE_DAYS * 86400000) return null;
    }
    const consent = {
      preferences: prefs.preferences === true,
      statistics: prefs.statistics === true,
      marketing: prefs.marketing === true
    };
    if (legacy) saveConsent(consent);
    return consent;
  }

  function saveConsent(consent) {
    const record = Object.assign({ version: CONSENT_VERSION, timestamp: Date.now() }, consent);
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record)); } catch (e) {}
  }

  function hasConsent(category) {
    if (category === "necessary") return true;
    return !!(currentConsent && currentConsent[category] === true);
  }

  function categoryOf(el) {
    return (el.getAttribute("data-consent-category") || "").trim().toLowerCase();
  }

  // Un <script> solo corre si se crea de nuevo; copiarlo o moverlo no basta
  function makeRunnableScript(old, wasBlocked) {
    const s = document.createElement("script");
    Array.prototype.forEach.call(old.attributes, function (attr) {
      if (wasBlocked && (attr.name === "type" || attr.name === "data-type" || attr.name === "data-consent-category")) return;
      s.setAttribute(attr.name, attr.value);
    });
    if (wasBlocked && old.getAttribute("data-type")) s.setAttribute("type", old.getAttribute("data-type"));
    if (old.nonce) s.nonce = old.nonce;
    if (old.src && !old.hasAttribute("async")) s.async = false; // respeta el orden entre scripts externos
    s.text = old.text;
    return s;
  }

  function activateBlockedContent() {
    document.querySelectorAll('script[type="text/plain"][data-consent-category]').forEach(function (old) {
      if (!hasConsent(categoryOf(old))) return;
      old.parentNode.replaceChild(makeRunnableScript(old, true), old);
    });
    document.querySelectorAll("template[data-consent-category]").forEach(function (tpl) {
      if (!hasConsent(categoryOf(tpl))) return;
      const fragment = tpl.content.cloneNode(true);
      fragment.querySelectorAll("script").forEach(function (old) {
        old.parentNode.replaceChild(makeRunnableScript(old, false), old);
      });
      tpl.parentNode.replaceChild(fragment, tpl);
    });
  }

  function deleteKnownCookies(category) {
    const patterns = KNOWN_COOKIES[category] || [];
    const hostParts = window.location.hostname.split(".");
    document.cookie.split(";").forEach(function (pair) {
      const name = pair.split("=")[0].trim();
      if (!name || !patterns.some(function (p) { return p.test(name); })) return;
      document.cookie = name + "=; Max-Age=0; path=/";
      for (let i = 0; i < hostParts.length - 1; i++) {
        document.cookie = name + "=; Max-Age=0; path=/; domain=" + hostParts.slice(i).join(".");
      }
    });
  }

  function notifyConsent() {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: "consent_banner_update",
      consent_preferences: hasConsent("preferences"),
      consent_statistics: hasConsent("statistics"),
      consent_marketing: hasConsent("marketing")
    });
    for (let i = consentListeners.length - 1; i >= 0; i--) {
      const listener = consentListeners[i];
      if (hasConsent(listener.category)) {
        consentListeners.splice(i, 1);
        try { listener.callback(); } catch (e) {}
      }
    }
  }

  // Aplica una decisión: Consent Mode, scripts bloqueados, evento y, si retiró algo, limpieza
  function applyConsent(next, isNewDecision) {
    const previous = currentConsent;
    currentConsent = {
      preferences: next.preferences === true,
      statistics: next.statistics === true,
      marketing: next.marketing === true
    };
    updateConsentToGTM();
    activateBlockedContent();
    notifyConsent();
    if (isNewDecision && previous) {
      const revoked = CATEGORIES.filter(function (c) { return previous[c] && !currentConsent[c]; });
      if (revoked.length) {
        // lo que ya cargó no se puede descargar: se borran sus cookies conocidas y se recarga
        revoked.forEach(deleteKnownCookies);
        window.location.reload();
      }
    }
  }

  window.ConsentBanner = {
    open: function () { if (consentBanner) showBanner(); },
    hasConsent: hasConsent,
    getConsent: function () { return currentConsent ? Object.assign({}, currentConsent) : null; },
    onConsent: function (category, callback) {
      if (typeof callback !== "function") return;
      if (hasConsent(category)) { callback(); return; }
      consentListeners.push({ category: category, callback: callback });
    }
  };

  // Cualquier enlace o botón con data-consent-open reabre el banner (p. ej. "Configurar cookies" en el footer)
  document.addEventListener("click", function (e) {
    const trigger = e.target && e.target.closest ? e.target.closest("[data-consent-open]") : null;
    if (trigger) {
      e.preventDefault();
      window.ConsentBanner.open();
    }
  });

  // --- integración con GTM (Google Consent Mode) ---
  // Solo se llama cuando el visitante ya decidió; antes rige el 'default' denegado del <head>
  function updateConsentToGTM() {
    if (!currentConsent) return;
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== "function") {
      window.gtag = function () { window.dataLayer.push(arguments); };
    }
    window.gtag('consent', 'update', {
      functionality_storage: "granted",  // Necesarias: siempre
      security_storage: "granted",       // Necesarias: siempre
      personalization_storage: currentConsent.preferences ? "granted" : "denied",
      analytics_storage: currentConsent.statistics ? "granted" : "denied",
      ad_storage: currentConsent.marketing ? "granted" : "denied",
      ad_personalization: currentConsent.marketing ? "granted" : "denied",
      ad_user_data: currentConsent.marketing ? "granted" : "denied"
    });
  }

  // --- apply config to CSS variables and inline values ---
  function applyConfig() {
    const consentTextEl = document.getElementById("consentText");
    if (consentTextEl) consentTextEl.innerText = config.text;
    const imgEl = minimizedIcon.querySelector("img");
    if (imgEl) imgEl.src = config.image;

    // base colors
    consentBanner.style.setProperty('--banner-bg', config.colors.bannerBg || '#f8f9fa');
    consentBanner.style.setProperty('--banner-text', config.colors.bannerText || '#000000');

    consentBanner.style.setProperty('--button-primary-bg', config.colors.buttonPrimaryBg || '#28a745');
    consentBanner.style.setProperty('--button-primary-text', config.colors.buttonPrimaryText || '#ffffff');

    consentBanner.style.setProperty('--button-secondary-bg', config.colors.buttonSecondaryBg || '#f2f2f2');
    consentBanner.style.setProperty('--button-secondary-text', config.colors.buttonSecondaryText || '#000000');

    // hover colors
    consentBanner.style.setProperty('--button-primary-hover-bg', config.colors.buttonHoverBg || '#218838');
    consentBanner.style.setProperty('--button-primary-hover-text', config.colors.buttonHoverText || '#ffffff');
    consentBanner.style.setProperty('--button-secondary-hover-bg', config.colors.buttonSecondaryHoverBg || '#e0e0e0');
    consentBanner.style.setProperty('--button-secondary-hover-text', config.colors.buttonSecondaryHoverText || '#000000');

    // switch colors
    consentBanner.style.setProperty('--switch-on-bg', config.colors.switchOnBg || '#28a745');
    consentBanner.style.setProperty('--switch-off-bg', config.colors.switchOffBg || '#cccccc');

    // close button
    consentBanner.style.setProperty('--close-btn-bg', config.colors.closeBtnBg || '#f2f2f2');
    consentBanner.style.setProperty('--close-btn-text', config.colors.closeBtnColor || '#000000');
    consentBanner.style.setProperty('--close-btn-hover-bg', config.colors.closeBtnHoverBg || '#e0e0e0');
    consentBanner.style.setProperty('--close-btn-hover-text', config.colors.closeBtnHoverColor || '#000000');

    consentBanner.style.setProperty('--icon-bg', config.colors.iconBg || '#28a745');

    // font sizes
    consentBanner.style.setProperty('--banner-font-size', config.fontSizes.bannerText || '16px');
    consentBanner.style.setProperty('--option-font-size', config.fontSizes.optionText || '15px');
    consentBanner.style.setProperty('--button-font-size', config.fontSizes.buttonText || '14px');

    // icon position
    if (config.iconPosition === "right") {
      minimizedIcon.style.left = "auto";
      minimizedIcon.style.right = "20px";
    } else {
      minimizedIcon.style.left = "20px";
      minimizedIcon.style.right = "auto";
    }

    // show/hide minimized icon
    if (!config.showMinimizedIcon) {
      minimizedIcon.style.display = "none";
    }
  }

  function showBanner() {
    consentBanner.classList.remove("hidden");
    consentOverlay.style.display = "block";
    minimizedIcon.style.display = "none";
  }

  function hideBanner() {
    consentBanner.classList.add("hidden");
    consentOverlay.style.display = "none";
    minimizedIcon.style.display = config.showMinimizedIcon ? "block" : "none";
  }

  function setSwitches(consent) {
    preferencesCheckbox.checked = !!(consent && consent.preferences);
    statisticsCheckbox.checked = !!(consent && consent.statistics);
    marketingCheckbox.checked = !!(consent && consent.marketing);
  }

  // Guarda lo que marcan los switches. Cerrar con la X sin marcar nada equivale a rechazar.
  function closeBanner() {
    const choice = {
      preferences: preferencesCheckbox.checked,
      statistics: statisticsCheckbox.checked,
      marketing: marketingCheckbox.checked
    };
    saveConsent(choice);
    hideBanner();
    applyConsent(choice, true);
  }

  function denyAll() {
    setSwitches(null);
    closeBanner();
  }

  function allowSelection() {
    closeBanner();
  }

  function allowAll() {
    setSwitches({ preferences: true, statistics: true, marketing: true });
    closeBanner();
  }

  function loadPreferences() {
    const stored = readStoredConsent();
    if (stored) {
      setSwitches(stored);
      hideBanner();
      applyConsent(stored, false);
    } else {
      // sin decisión válida: todo apagado hasta que elija
      setSwitches(null);
      showBanner();
    }
  }

  // --- Eventos ---
  // Add event listeners with null checks
  if (closeBtn) closeBtn.addEventListener("click", closeBanner);
  if (minimizedIcon) minimizedIcon.addEventListener("click", showBanner);
  if (denyAllBtn) denyAllBtn.addEventListener("click", denyAll);
  if (allowSelectionBtn) allowSelectionBtn.addEventListener("click", allowSelection);
  if (allowAllBtn) allowAllBtn.addEventListener("click", allowAll);


  // --- Statistics/Marketing button tracking ---
  const statsMarketingBtn = document.getElementById("statistics-marketing-button");
  if (statsMarketingBtn) {
    statsMarketingBtn.addEventListener("click", function() {
      // Only track if both Statistics and Marketing are enabled
      const statsEnabled = statisticsCheckbox ? statisticsCheckbox.checked : false;
      const marketingEnabled = marketingCheckbox ? marketingCheckbox.checked : false;
      
      if (statsEnabled && marketingEnabled) {
        // Send GTM event with tracking
        gtag('event', 'statistics_marketing_button_click', {
          'event_category': 'engagement',
          'event_label': 'Statistics Marketing Button',
          'value': 1
        });
        console.log('Statistics and Marketing tracking enabled - button click tracked');
      } else {
        console.log('Statistics and Marketing not enabled - click not tracked');
        alert('Please enable Statistics and Marketing cookies to track this button click.');
      }
    });
  }

  // --- Inicializar ---
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      applyConfig();
      loadPreferences();
    });
  } else {
    applyConfig();
    loadPreferences();
  }

  window.WPConsentBannerInit = function(){
    try {
      applyConfig();
      loadPreferences();
    } catch(e) {}
  };

  window.WPConsentBannerLoaded = true;

})(window, document);
