var { ExtensionCommon } = ChromeUtils.importESModule(
  "resource://gre/modules/ExtensionCommon.sys.mjs"
);

const SVG_NS = "http://www.w3.org/2000/svg";

function renderCopyIcon(doc, btn, copied = false) {
  btn.textContent = "";
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", copied ? "#10b981" : "currentColor");
  svg.setAttribute("stroke-width", copied ? "2.5" : "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");

  if (!copied) {
    const rect = doc.createElementNS(SVG_NS, "rect");
    rect.setAttribute("x", "9");
    rect.setAttribute("y", "9");
    rect.setAttribute("width", "13");
    rect.setAttribute("height", "13");
    rect.setAttribute("rx", "2");
    rect.setAttribute("ry", "2");

    const path = doc.createElementNS(SVG_NS, "path");
    path.setAttribute(
      "d",
      "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
    );

    svg.appendChild(rect);
    svg.appendChild(path);
  } else {
    const poly = doc.createElementNS(SVG_NS, "polyline");
    poly.setAttribute("points", "20 6 9 17 4 12");
    svg.appendChild(poly);
  }

  btn.appendChild(svg);
}

var contactCopyBtn = class extends ExtensionCommon.ExtensionAPI {
  getAPI(context) {
    return {
      contactCopyBtn: {
        async init() {
          const Services =
            globalThis.Services ||
            ChromeUtils.importESModule("resource://gre/modules/Services.sys.mjs").Services;

          const cleanups = [];
          const watchedDocs = new WeakSet();

          function copyText(win, text, btn) {
            const value = String(text || "").trim();
            if (!value) return;

            Cc["@mozilla.org/widget/clipboardhelper;1"]
              .getService(Ci.nsIClipboardHelper)
              .copyString(value);

            renderCopyIcon(btn.ownerDocument, btn, true);
            btn.title = "Copiado!";
            const timerWin = win || Services.wm.getMostRecentWindow(null);
            timerWin?.setTimeout(() => {
              renderCopyIcon(btn.ownerDocument, btn, false);
              btn.title = "Copiar e-mail";
            }, 1500);
          }

          function makeBtn(doc, getValue) {
            const btn = doc.createElementNS("http://www.w3.org/1999/xhtml", "button");
            btn.type = "button";
            btn.className = "tb-copy-email-btn";
            btn.title = "Copiar e-mail";
            btn.setAttribute("aria-label", "Copiar e-mail");
            renderCopyIcon(doc, btn, false);

            btn.style.cssText = [
              "display:inline-flex",
              "align-items:center",
              "justify-content:center",
              "padding:3px",
              "min-width:22px",
              "min-height:22px",
              "background:transparent",
              "border:1px solid transparent",
              "border-radius:4px",
              "color:inherit",
              "cursor:pointer",
              "vertical-align:middle",
              "flex:0 0 auto"
            ].join(";");

            btn.addEventListener("mouseenter", () => {
              btn.style.backgroundColor = "rgba(128,128,128,0.25)";
            });
            btn.addEventListener("mouseleave", () => {
              btn.style.backgroundColor = "transparent";
            });
            btn.addEventListener("click", (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              copyText(doc.defaultView, getValue(), btn);
            });

            return btn;
          }

		function injectPopup(doc) {
		  const el = doc.getElementById("editContactEmail");
		  if (!el || !el.parentElement) return;

		  const parent = el.parentElement;
		  if (parent.querySelector(".tb-copy-email-btn")) return;

		  const btn = makeBtn(doc, () => el.value || el.textContent || "");
		  btn.style.marginLeft = "6px";

		  // Garante que o input não estica para cima do botão e mantém ambos na coluna 2
		  const box = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
		  box.className = "tb-edit-email-box";
		  box.style.cssText = [
			"display:inline-flex",
			"align-items:center",
			"gap:6px",
			"grid-column:2",
			"min-width:0",
			"width:fit-content",
			"max-width:100%"
		  ].join(";");

		  parent.insertBefore(box, el);
		  box.appendChild(el);
		  box.appendChild(btn);
}

          function injectAddressBook(doc) {
			  const root =
				doc.getElementById("detailsPane") ||
				doc.getElementById("contactDetails") ||
				doc.body;
			  if (!root) return;

			  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
			  const candidates = root.querySelectorAll("span, div, p, a, label");

			  for (const el of candidates) {
				if (el.id === "editContactEmail") continue;
				if (el.closest("#editContactPanel, [id*='editContact']")) continue;
				if (el.classList.contains("tb-copy-email-btn")) continue;
				if (el.closest(".tb-copy-email-wrap")) continue;
				if (el.children.length > 0) continue;

				const text = String(el.textContent || "").trim();
				if (!emailRegex.test(text)) continue;

				const wrap = doc.createElementNS("http://www.w3.org/1999/xhtml", "span");
				wrap.className = "tb-copy-email-wrap";
				wrap.style.cssText =
				  "display:inline-flex;align-items:center;gap:6px;width:fit-content;max-width:100%;";

				const span = doc.createElementNS("http://www.w3.org/1999/xhtml", "span");
				span.textContent = text;
				span.style.wordBreak = "break-all";

				const btn = makeBtn(doc, () => (span.textContent || "").trim());
				btn.style.marginLeft = "0";

				el.textContent = "";
				wrap.appendChild(span);
				wrap.appendChild(btn);
				el.appendChild(wrap);
			  }
}

          function processDoc(doc) {
            if (!doc || !doc.documentElement) return;
            injectPopup(doc);
            injectAddressBook(doc);
          }

          function watchDoc(doc) {
            if (!doc || watchedDocs.has(doc)) return;
            watchedDocs.add(doc);
            processDoc(doc);

            const view = doc.defaultView;
            const target = doc.body || doc.documentElement;
            if (view?.MutationObserver && target) {
              const obs = new view.MutationObserver(() => processDoc(doc));
              obs.observe(target, { childList: true, subtree: true, characterData: true });
              cleanups.push(() => obs.disconnect());
            }
          }

          function scanAndWatchTree(win) {
            if (!win || !win.document) return;
            watchDoc(win.document);
            processDoc(win.document);

            const frames = win.document.querySelectorAll("browser, iframe");
            for (const f of frames) {
              if (f.contentDocument) {
                watchDoc(f.contentDocument);
                processDoc(f.contentDocument);
                if (f.contentWindow) {
                  scanAndWatchTree(f.contentWindow);
                }
              }
              const onFrameLoad = () => {
                if (f.contentDocument) {
                  watchDoc(f.contentDocument);
                  processDoc(f.contentDocument);
                }
                if (f.contentWindow) {
                  scanAndWatchTree(f.contentWindow);
                }
              };
              f.addEventListener("load", onFrameLoad, true);
              cleanups.push(() => {
                try {
                  f.removeEventListener("load", onFrameLoad, true);
                } catch (_) {}
              });
            }
          }

          function attachWin(win) {
            if (!win || !win.document) return;
            scanAndWatchTree(win);

            const onRefresh = () => {
              scanAndWatchTree(win);
              win.setTimeout?.(() => scanAndWatchTree(win), 60);
            };

            win.addEventListener("popupshowing", onRefresh, true);
            win.addEventListener("select", onRefresh, true);
            win.addEventListener("load", onRefresh, true);

            cleanups.push(() => {
              try {
                win.removeEventListener("popupshowing", onRefresh, true);
                win.removeEventListener("select", onRefresh, true);
                win.removeEventListener("load", onRefresh, true);
              } catch (_) {}
            });
          }

          const enumWin = Services.wm.getEnumerator(null);
          while (enumWin.hasMoreElements()) {
            attachWin(enumWin.getNext());
          }

          const winObs = {
            observe(subject) {
              subject.addEventListener("load", () => attachWin(subject), { once: true });
            }
          };
          Services.obs.addObserver(winObs, "chrome-document-global-created");

          context.callOnClose({
            close() {
              Services.obs.removeObserver(winObs, "chrome-document-global-created");
              for (const fn of cleanups) fn();
            }
          });
        }
      }
    };
  }
};